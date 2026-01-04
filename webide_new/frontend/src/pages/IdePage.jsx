import React, { useState, useEffect, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import Header from "../components/ide/Header";
import Sidebar from "../components/ide/Sidebar";
import FileTabs from "../components/ide/FileTabs";
import Editor from "../components/ide/Editor";
import TerminalApp from "../components/ide/Terminal";
import GuiOverlay from "../components/ide/GuiOverlay";
import { Terminal } from "xterm";
import { FitAddon } from "xterm-addon-fit";
import { useNavigate, useParams } from "react-router-dom";
import { setContainer, updateContainerUrls, resetCurrentContainer } from "../store/containerSlice";
import { initializeProject, resetProject } from '../store/projectSlice';
import { newPageOpen } from '../store/openPageSlice';
import config from "../store/config";
import axios from "axios";

export default function IdePage() {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { cid: cidFromUrl } = useParams();


    const fastBase = config.fastapiUrl

    // const token = useSelector((s) => s.user.token); // REMOVED
    // const isLoggedIn = !!token; // REMOVED
    const token = "mvp-guest-token"; // Dummy token for API compatibility
    const { current, projects } = useSelector((s) => s.container);
    const { isLoaded, tree, fileMap } = useSelector((state) => state.project);
    const { current: activeFileId } = useSelector((state) => state.openPage);

    const [sid, setSid] = useState(null);
    const [isGuiVisible, setGuiVisible] = useState(false);
    const [terminalHeight, setTerminalHeight] = useState(400);
    const [isResizing, setIsResizing] = useState(false);
    const [mode, setMode] = useState("cli");
    const [url, setUrl] = useState("");

    const termRef = useRef(null);
    const fitRef = useRef(null);

    // 이미 로드되지 않은 경우 프로젝트 로드 -- 제거됨
    // useEffect(() => {
    //     if (isLoggedIn && projects.length === 0) {
    //         dispatch(loadProjects());
    //     }
    // }, [isLoggedIn, projects.length, dispatch]);

    // 기본 컨테이너 초기화
    useEffect(() => {
        // 이미 설정되지 않은 경우에만 초기화 (또는 재연결 보장을 위해 항상)
        // 강제 확인

        (async () => {
            try {
                // /init을 호출하여 기본 컨테이너 가져오기/생성
                // 수정됨: fastBase가 절대 경로이므로 window.location.origin 제거
                const res = await axios.post(`${fastBase}/init`);
                const data = res.data;

                dispatch(setContainer({
                    cid: data.cid,
                    wsUrl: data.ws_url,
                    vncUrl: data.vnc_url,
                    name: data.name
                }));
            } catch (e) {
                console.error("초기화 실패:", e);
                // alert("컨테이너 접속 실패. 새로고침 해주세요.");
                // Retry logic could be added here
            }
        })();
    }, [dispatch]);

    // 컨테이너가 설정되면 프로젝트 파일 초기화
    useEffect(() => {
        if (current?.cid && !isLoaded) {
            dispatch(initializeProject({ cid: current.cid }));
        }
    }, [current?.cid, isLoaded, dispatch]);

    // 열린 파일이 없으면 첫 번째 파일 자동 선택
    useEffect(() => {
        if (isLoaded && !activeFileId && tree.children?.length > 0) {
            const firstFile = tree.children.find(c => c.type === 'file');
            if (firstFile) {
                dispatch(newPageOpen(firstFile.id));
            }
        }
    }, [isLoaded, activeFileId, tree.children, dispatch]);


    const startResizing = () => setIsResizing(true);
    const stopResizing = () => setIsResizing(false);
    const handleMouseMove = (e) => {
        if (!isResizing) return;
        const newHeight = window.innerHeight - e.clientY;
        setTerminalHeight(Math.max(newHeight, 100));
    };

    useEffect(() => {
        if (fitRef.current) fitRef.current.fit();
    }, [terminalHeight]);

    useEffect(() => {
        window.addEventListener("mousemove", handleMouseMove);
        window.addEventListener("mouseup", stopResizing);
        return () => {
            window.removeEventListener("mousemove", handleMouseMove);
            window.removeEventListener("mouseup", stopResizing);
        };
    }, [isResizing]);

    useEffect(() => {
        if (current?.wsUrl) {
            console.log("WS URL >>>", current.wsUrl);
        }
    }, [current?.wsUrl]);

    // xterm + WebSocket 초기화
    useEffect(() => {
        const wsEndpoint = current?.wsUrl || current?.ws_url;
        if (!wsEndpoint) return;

        let term = new Terminal({
            fontFamily: 'monospace, "MesloLGS NF", "Fira Code", "Consolas"',
            fontSize: 14,
            cursorBlink: true,
            scrollback: 5000,
            convertEol: true,
        });
        const fitAddon = new FitAddon();
        term.loadAddon(fitAddon);
        fitRef.current = fitAddon;

        let ws; // 소켓 변수를 바깥으로 뺍니다.

        // 모든 실행을 0.1~0.2초 뒤로 늦춥니다. (DOM 확보 시간)
        setTimeout(() => {
            if (!termRef.current) return;

            // 1. 터미널 오픈
            term.open(termRef.current);
            term.focus();

            try {
                fitAddon.fit();
            } catch (e) {
                console.warn("Initial fit failed:", e);
            }

            term.write("\r\n🔧 xterm ready. Connecting...\r\n");

            // 2. 소켓 연결 시작
            // 수정됨: window.location.host (프론트엔드 포트) 대신 fastBase (백엔드 포트) 사용
            const wsBase = fastBase.replace("http://", "ws://").replace("https://", "wss://");
            const fullWsUrl = `${wsBase}${wsEndpoint}`;
            ws = new WebSocket(fullWsUrl);

            ws.onopen = () => {
                term.write("🟢 WebSocket connected.\r\n");

                // 터미널에서 입력한 데이터를 백엔드로 전송하는 이벤트 연결
                term.onData((data) => {
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.send(data);
                    }
                });

                term.focus(); // 터미널 포커스 강제 부여

                // 프롬프트를 깨우기 위해 엔터값 한 번 전송
                ws.send("\n");
            };

            ws.onmessage = (e) => {
                try {
                    const msg = JSON.parse(e.data);
                    if (msg?.sid) {
                        setSid(msg.sid);
                        term.write(`(session: ${msg.sid})\r\n`);
                        return;
                    }
                } catch { }
                term.write(e.data);
            };

            ws.onerror = (err) => {
                console.error("[WS] error:", err);
                term.write("\r\n🔴 WebSocket error. Check Nginx timeouts.\r\n");
            };
        }, 200);

        const onResize = () => {
            if (fitRef.current) fitRef.current.fit();
        };
        window.addEventListener("resize", onResize);

        return () => {
            window.removeEventListener("resize", onResize);
            if (ws) ws.close();
            term.dispose();
        };
    }, [current?.wsUrl]);


    // 구성 요소의 나머지 부분...
    // 중복 선택자 제거


    const handleSave = async () => {
        if (!current?.cid) {
            alert("컨테이너 정보를 찾을 수 없습니다.");
            return;
        }

        const code = fileMap[activeFileId]?.content || "";

        try {
            const res = await fetch(`${fastBase}/save`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    code, // 현재 파일 내용 추가
                    tree,
                    fileMap,
                    run_code: activeFileId,
                    container_id: current.cid,
                }),
            });
            alert("코드가 성공적으로 저장되었습니다.");

        } catch (e) {
            console.error(e);
            alert("저장 요청 중 오류가 발생했습니다.");
        }
    };

    return (
        <div className="flex flex-col h-screen">
            <Header
                sid={sid}
                setMode={setMode}
                onRun={(u) => { setGuiVisible(true); setUrl(u); }}
                onSave={handleSave}
                currentCid={current?.cid}
            />
            <div className="flex flex-1 overflow-hidden">
                <div className="w-64 shrink-0 h-full">
                    <Sidebar />
                </div>

                <div className="w-1 bg-[#333]" />
                <div className="flex-1 flex flex-col min-h-0">
                    {isLoaded && Object.keys(fileMap).length > 1 ? (
                        <>
                            <FileTabs />
                            <Editor />
                        </>
                    ) : (
                        <div className="flex-1 flex items-center justify-center bg-[#1E1E1E] text-gray-500">
                            <p>{isLoaded ? "프로젝트가 비어있습니다." : "프로젝트 로딩 중..."}</p>
                        </div>
                    )}
                    <div className="h-1 bg-[#333] cursor-row-resize" onMouseDown={() => setIsResizing(true)} />
                    {/* 터미널 영역 */}
                    <div style={{ height: terminalHeight }} className="shrink-0">
                        <TerminalApp
                            termRef={termRef}
                            onTerminalClick={() => {
                                if (fitRef.current) fitRef.current.fit();
                            }}
                        />
                    </div>

                    {!current?.wsUrl && (
                        <div className="p-2 text-sm text-yellow-300 bg-yellow-900">
                            WebSocket URL이 없어 연결을 대기 중입니다. 잠시만 기다려 주세요…
                        </div>
                    )}
                </div>
            </div>

            {isGuiVisible && <GuiOverlay url={url} onClose={() => setGuiVisible(false)} />}
            {isResizing && <div className="fixed inset-0 cursor-row-resize" onMouseUp={stopResizing} onMouseLeave={stopResizing} />}
        </div>
    );
}
