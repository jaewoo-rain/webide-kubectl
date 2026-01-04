from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware
from app.models import CodeRequest
from app.k8s_manager import k8s_manager
from app.config import CONTAINER_PORT_NOVNC
from app.utils.util import create_file
from typing import Dict, Any, List, Optional, Tuple
from pydantic import BaseModel
import datetime
import uuid
import asyncio
import time
from kubernetes import client
from kubernetes.stream import stream
from app.config import NAMESPACE
import time

app = FastAPI(title="WebIDE Orchestrator (MVP)")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Constants
WORKSPACE = "/home/project"
venv_path = "/tmp/user_venv"
sessions: Dict[Tuple[str, str], any] = {}

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.post("/init")
def init_default_container():
    print("🚀 DEBUG: /init called")
    username = "guest"
    project_name = "default"
    try:
        pods = k8s_manager.list_vnc_pods(username)
        if pods and len(pods) > 0:
             # 첫 번째 컨테이너 선택
             target = pods[0]
             print(f"🚀 DEBUG: Found existing pod: {target}")
        else:
             # 새 컨테이너 생성
             print("🚀 DEBUG: Creating new pod...")
             target = k8s_manager.create_vnc_pod(username, project_name)
        
        # ID 접근 방식 통일
        cid = target.get("containerId") or target.get("pod_name")
        
        # URL 재계산 (중복 로직이지만 안전함)
        k8s_host = "192.168.0.2"
        # Node port는 'node_port'에 있거나 (생성 시), 가져와야 할 수 있음 (목록/대체)
        node_port = target.get("node_port")
        print(f"🚀 DEBUG: Initial node_port: {node_port}")
        
        if not node_port:
             node_port = k8s_manager.get_pod_node_port(cid)
             print(f"🚀 DEBUG: Fetched node_port: {node_port}")
             
        vnc_url = f"http://{k8s_host}:{node_port}/vnc.html?autoconnect=true&password=jaewoo"
        ws_url = f"/ws?cid={cid}&sid={uuid.uuid4().hex}"
        
        # Self-healing: if node_port is missing, the service is likely gone.
        if not node_port or str(node_port) == "None":
             print(f"⚠️ Pod {cid} exists but Service lost (NodePort=None). Deleting and retrying...")
             try:
                 k8s_manager.core_v1.delete_namespaced_pod(name=cid, namespace=NAMESPACE)
                 # Wait a bit or letting the client retry (503?)
                 # For simplicity, we can't block here easily without logic. 
                 # Instead, return a specific error or recursively retry (dangerous for stack depth).
                 # Best approach: Return error asking client to reload, OR cleanup and return 503.
                 time.sleep(1) # Give K8s a moment
             except Exception as e:
                 print(f"Error deleting zombie pod: {e}")
             
             # Recurse once?
             # return init_default_container() 
             # To avoid recursion loop if things are really broken, let's just create a NEW one.
             # Actually, simpler: just raise HTTPException telling frontend to retry.
             # Or, proceed to recreate immediately?
             # Let's try recreating via k8s_manager.create_vnc_pod directly after cleanup (but names must differ).
             
             # Force clean state
             target = k8s_manager.create_vnc_pod(username, project_name)
             cid = target.get("pod_name")
             node_port = target.get("node_port")
             vnc_url = f"http://{k8s_host}:{node_port}/vnc.html?autoconnect=true&password=jaewoo"
             ws_url = f"/ws?cid={cid}&sid={uuid.uuid4().hex}"

        # 워크스페이스 초기화
        k8s_manager.exec_run(cid, ["mkdir", "-p", WORKSPACE])

        return {
            "ipv4": k8s_host,
            "publicIp": k8s_host,
            "nodePort": node_port,
            "vnc_url": vnc_url,
            "ws_url": ws_url,
            "cid": cid
        }
    except Exception as e:
        # 대체: 목록 조회 실패 시 그냥 새로 생성
        print(f"Init Error: {e}")
        # Improve later
        raise HTTPException(status_code=500, detail=str(e))





# == WebSocket Terminal (터미널 실시간 통신) == #
@app.websocket("/ws")
async def websocket_terminal(
    websocket: WebSocket, 
    cid: str = Query(..., alias="cid"), # 접속할 컨테이너 ID (Pod Name)
    client_sid: Optional[str] = Query(None, alias="sid") # 재접속 시 사용할 세션 ID (없으면 생성)
):
    print(f"🔥 /ws 접속 시도: cid={cid}, sid={client_sid}")
    
    # 1. 웹소켓 연결 수락 (Handshake)
    await websocket.accept()
    print("✅ WS Handshake accepted")
    
    try:
        # 2. 쿠버네티스 Pod와 실행 스트림(Stream) 연결
        print(f"⏳ K8s connecting to pod {cid}...")
        v1 = k8s_manager.core_v1
        resp = stream(v1.connect_get_namespaced_pod_exec, 
                      name=cid, namespace=NAMESPACE,
                      command=["/bin/bash"], 
                      stderr=True, stdin=True, stdout=True, tty=True, 
                      _preload_content=False)
        print("✅ K8s Stream connected")

        # 3. 세션 관리 (Session Management)
        # 실행(Run) 기능 등에서 이 터미널 세션에 명령어를 주입하기 위해
        # 전역 딕셔너리(sessions)에 스트림 객체(resp)를 저장해둡니다.
        if not client_sid: client_sid = uuid.uuid4().hex
        key = (cid, client_sid)
        sessions[key] = resp 
        
        # 클라이언트에게 세션 ID를 알려주어 나중에 재사용할 수 있게 함
        await websocket.send_json({"sid": client_sid})
        
        # 터미널 프롬프트(예: bash$)가 바로 뜨도록 엔터 키 입력 전송
        resp.write_stdin("\n")
        print("✅ Initial newline sent")

        # 4. Pod -> 웹소켓 (읽기 루프)
        # 컨테이너에서 나오는 출력을 읽어서 브라우저로 전송
        async def read_from_pod():
            try:
                print("🔄 Reader loop started")
                while resp.is_open():
                    if resp.peek_stdout():
                        data = resp.read_stdout()
                        if data: 
                            # print(f"Pod output: {len(data)} bytes") # 너무 시끄러울 수 있음
                            await websocket.send_text(data)
                    await asyncio.sleep(0.01)
                print("🛑 Reader loop ended (stream closed)")
            except Exception as e:
                print(f"❌ Read Error: {e}")

        # 5. 웹소켓 -> Pod (쓰기 루프)
        # 브라우저에서 사용자가 타이핑한 키 입력을 받아서 컨테이너로 전송
        async def write_to_pod():
            try:
                print("🔄 Writer loop started")
                while resp.is_open():
                    msg = await websocket.receive_text()
                    # print(f"User input: {msg}")
                    resp.write_stdin(msg) # 컨테이너 쉘에 키 입력 전달
                print("🛑 Writer loop ended (stream closed)")
            except WebSocketDisconnect:
                print("👋 Client disconnected")
            except Exception as e:
                print(f"❌ Write Error: {e}")

        # 읽기 루프와 쓰기 루프를 동시에 실행 (Concurrency)
        await asyncio.gather(read_from_pod(), write_to_pod())
        
    except Exception as e:
        print(f"❌ WS Error: {e}")
    finally:
        print("🧹 WS Cleanup")
        # 연결이 끊어지면 세션 정보 삭제 및 스트림 정리
        if 'key' in locals(): sessions.pop(key, None)
        if 'resp' in locals(): resp.close()

# == File System == #
@app.get("/files/{cid}")
def get_files(cid: str):
    # 워크스페이스 존재 여부 확인
    k8s_manager.exec_run(cid, ["mkdir", "-p", WORKSPACE])
    
    # find를 사용하여 모든 파일 경로 나열
    raw_output = k8s_manager.exec_run(cid, ["bash", "-c", f"find {WORKSPACE} -maxdepth 3 -not -path '*/.*' -print0"])
    
    if not raw_output:
        # 기본 빈 상태
        return {
            "tree": {"id": "root", "type": "folder", "children": []},
            "fileMap": {"root": {"name": "", "type": "folder"}}
        }

    paths = [p for p in raw_output.split('\0') if p]
    file_map = {"root": {"name": "", "type": "folder"}}
    tree = {"id": "root", "type": "folder", "children": []}
    
    # 트리 생성을 위한 헬퍼
    path_to_id = {WORKSPACE: "root"}
    
    import pathlib
    for path_str in sorted(paths):
        if path_str == WORKSPACE: continue
        
        # 타입 결정
        # 다른 find를 실행하거나 추측/확인할 수 있음.
        # MVP 속도를 위해 'ls -F' 등을 사용하거나...
        # 하지만 이미 find가 실행 중임. 'find -type f'와 'find -type d'를 별도로 사용하거나 출력을 파싱.
        # 사실, 일단 '.'이 있으면 파일이라고 가정하거나...
        # 더 좋은 방법: find -printf "%p:%y\0" 사용 (하지만 모든 find 버전이 지원하지는 않음)
        # 그냥 2번의 find 실행.
        pass

    # 단순화되었지만 실제 구현
    file_list_raw = k8s_manager.exec_run(cid, ["bash", "-c", f"find {WORKSPACE} -maxdepth 3 -type f -not -path '*/.*' -print0"])
    dir_list_raw = k8s_manager.exec_run(cid, ["bash", "-c", f"find {WORKSPACE} -maxdepth 3 -type d -not -path '*/.*' -print0"])
    
    files = [p for p in file_list_raw.split('\0') if p and p != WORKSPACE]
    dirs = [p for p in dir_list_raw.split('\0') if p and p != WORKSPACE]
    
    for d_path in sorted(dirs):
        p = pathlib.Path(d_path)
        node_id = f"dir_{uuid.uuid4().hex[:8]}"
        path_to_id[d_path] = node_id
        file_map[node_id] = {"name": p.name, "type": "folder"}
        
    for f_path in sorted(files):
        p = pathlib.Path(f_path)
        node_id = f"file_{uuid.uuid4().hex[:8]}"
        path_to_id[f_path] = node_id
        
        # 내용 읽기 (MVP를 위해 작은 파일만)
        content = k8s_manager.exec_run(cid, ["cat", f_path])
        file_map[node_id] = {"name": p.name, "type": "file", "content": content}

    # 자식 구조 생성
    for path_str, node_id in path_to_id.items():
        if path_str == WORKSPACE: continue
        p = pathlib.Path(path_str)
        parent_path = str(p.parent)
        parent_id = path_to_id.get(parent_path, "root")
        
        # 트리에서 부모 노드를 찾거나 생성 (단순화됨: 대부분 루트 자식이라고 가정)
        # MVP에서는 대부분 루트에 파일이 있음.
        node_type = file_map[node_id]["type"]
        
        # 플랫 구조인 경우
        if parent_id == "root":
            tree["children"].append({"id": node_id, "type": node_type})
            # 폴더인 경우 중첩된 자식이 필요함.
            # 지금은 대부분 플랫하게 유지하거나 간단한 1단계 지원 추가.
            if node_type == "folder":
                tree["children"][-1]["children"] = []

    return {
        "tree": tree,
        "fileMap": file_map
    }

class SaveRequest(BaseModel):
    container_id: str
    fileMap: Dict
    tree: Dict
    code: str
    run_code: str = None

@app.post("/save")
def save_files(req: SaveRequest):
    # 컨테이너에 실제로 쓰기
    k8s_manager.exec_run(req.container_id, ["mkdir", "-p", WORKSPACE])
    create_file(req.container_id, req.tree, req.fileMap, req.run_code, base_path=WORKSPACE, exec_callback=k8s_manager.exec_run)
    return {"status": "saved"}

@app.post("/run")
def run_code(req: CodeRequest):
    print(f"🚀 DEBUG: /run called for CID: {req.container_id}, SID: {req.session_id}")
    try:
        # Check if pod exists first
        try:
             pod = k8s_manager.core_v1.read_namespaced_pod(req.container_id, NAMESPACE)
             print(f"🚀 DEBUG: Pod {req.container_id} status: {pod.status.phase}")
        except Exception as p_err:
             print(f"🚀 DEBUG: Pod {req.container_id} NOT FOUND! {p_err}")
             raise HTTPException(404, detail=f"Container {req.container_id} not found")

        k8s_manager.exec_run(req.container_id, ["mkdir", "-p", WORKSPACE])
        exec_path = create_file(req.container_id, req.tree, req.fileMap, req.run_code, base_path=WORKSPACE, exec_callback=k8s_manager.exec_run)
        
        # 이전 프로세스 종료
        k8s_manager.exec_run(req.container_id, ["bash", "-c", f"pkill -f '{WORKSPACE}' || true"])
        
        # 세션이 존재하면 PTY로 전송
        key = (req.container_id, req.session_id)
        if key in sessions:
            sessions[key].write_stdin(f"python3 '{exec_path}'\n")
            
            # GUI 윈도우 생성 감지
            for _ in range(10): # 0.2초 간격으로 총 10번 (2초) 확인
                try:
                    # xwininfo 명령어로 현재 DISPLAY(:1)에 뜬 윈도우 목록을 조회
                    # grep으로 유의미한 윈도우가 있는지 확인
                    cmd = ["bash", "-c", "DISPLAY=:1 xwininfo -root -tree | grep -E '\"[^ ]+\"' && echo yes || echo no"]
                    output = k8s_manager.exec_run(req.container_id, cmd)
                    
                    if "yes" in output:
                        print(f"GUI 윈도우 감지됨")
                        return {"mode": "gui"} # 윈도우가 감지되면 모드를 gui로 전환
                        
                    time.sleep(0.2)
                except Exception as check_err:
                    print(f"GUI Check failed: {check_err}")
                    
            print(f"GUI 감지 안됨 -> CLI모드")
            return {"mode": "cli"}  # 감지 안 되면 cli 모드
        else:
            print(f"세션 NOT found for {key}. Keys avail: {list(sessions.keys())}")
            return {"message": "No terminal session found, but code saved."}
            
    except Exception as e: 
        raise HTTPException(500, detail=str(e))
