import React from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { resetCurrentContainer, setContainer } from "../../store/containerSlice";
import { resetProject } from "../../store/projectSlice";
import config from "../../store/config";

export default function Header({ onRun, setMode, sid, onSave, currentCid }) {
  // const navigate = useNavigate(); // "뒤로" 버튼을 제거하거나 리로드에 사용하는 경우 필요 없음
  const dispatch = useDispatch();

  const fastBase = config.fastapiUrl

  // const { projects } = useSelector((state) => state.container); // 제거됨
  const { tree, fileMap } = useSelector((state) => state.project);
  const currentPageId = useSelector((state) => state.openPage.current);
  const vncUrl = useSelector((state) => state.container.current?.vncUrl);
  const code = fileMap[currentPageId]?.content || "";

  // 프로젝트 변경 로직 - 싱글톤을 위해 제거됨
  // const handleProjectChange = (e) => { ... };

  // 코드 실행
  const runCode = async () => {
    if (!currentPageId) {
      alert("실행할 파일이 없습니다. 사이드바에서 파일을 선택해주세요.");
      return;
    }
    if (!sid) {
      alert("WS 세션이 아직 준비되지 않았습니다.");
      return;
    }
    if (!currentCid) {
      alert("컨테이너 ID를 찾을 수 없습니다.");
      return;
    }

    try {
      const res = await fetch(`${fastBase}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          tree: tree,
          fileMap: fileMap,
          run_code: currentPageId,
          session_id: sid,
          container_id: currentCid,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        console.error("RUN failed:", res.status, errData);
        alert(`실행 실패 (${res.status})`);
        return;
      }

      const data = await res.json();
      setMode(data.mode);

      if (data.mode === "gui") {
        let targetUrl = vncUrl;

        // Self-Healing: URL이 유효하지 않으면 재발급 시도
        if (!targetUrl || targetUrl.includes(":None")) {
          console.log("⚠️ Invalid VNC URL detected. Refetching...");
          try {
            const initRes = await fetch(`${fastBase}/init`, { method: "POST" });
            const initData = await initRes.json();

            if (initData.vnc_url && !initData.vnc_url.includes(":None")) {
              console.log("✅ VNC URL refreshed:", initData.vnc_url);
              targetUrl = initData.vnc_url;

              // 변수명 정규화 (frontend expects wsUrl)
              const normalizedData = {
                ...initData,
                wsUrl: initData.ws_url,
                vncUrl: initData.vnc_url
              };

              // Redux Store 및 LocalStorage 업데이트
              dispatch(setContainer(normalizedData));
            } else {
              throw new Error("Refetched URL is still invalid.");
            }
          } catch (err) {
            console.error("VNC URL Refresh failed:", err);
            alert("GUI 연결 정보를 갱신할 수 없습니다. 페이지를 새로고침 해주세요.");
            return;
          }
        }

        onRun(targetUrl);
      }
    } catch (e) {
      console.error(e);
      alert("실행 요청 중 오류가 발생했습니다.");
    }
  };

  return (
    <header className="bg-[#252526] h-12 flex items-center px-4 border-b border-[#333]">
      <div className="flex items-center">
        <span className="font-['Pacifico'] text-xl text-white mr-4">Web-IDE</span>
        {/* 간단한 상태 배지? */}
        <span className="text-xs text-gray-400 border border-gray-600 rounded px-2 py-0.5">
          {currentCid ? `Container: ${currentCid.substring(0, 8)}...` : "Connecting..."}
        </span>
      </div>

      <div className="flex-1"></div>

      <div className="flex items-center space-x-2">
        <button
          onClick={runCode}
          disabled={!sid || !currentCid || !currentPageId}
          className="flex items-center bg-primary hover:bg-opacity-80 text-white px-3 py-1.5 rounded-button whitespace-nowrap disabled:opacity-50"
        >
          <div className="w-5 h-5 flex items-center justify-center mr-1">
            <i className="ri-play-fill" />
          </div>
          <span>실행</span>
        </button>

        <button
          onClick={onSave}
          disabled={!sid || !currentCid || !currentPageId}
          className="flex items-center bg-[#3C3C3C] hover:bg-opacity-80 text-white px-3 py-1.5 rounded-button whitespace-nowrap disabled:opacity-50"
        >
          <div className="w-5 h-5 flex items-center justify-center mr-1">
            <i className="ri-save-line" />
          </div>
          <span>저장</span>
        </button>
      </div>
    </header>
  );
}
