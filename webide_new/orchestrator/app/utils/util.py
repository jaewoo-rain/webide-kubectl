from typing import List, Dict, Callable

# == 파일 생성 로직 (K8s 대응 버전) == #
def create_file(pod_name: str, tree: Dict, fileMap: Dict, run_code: str, base_path: str = "/opt", path: List[str] = None, exec_callback: Callable = None):
    if path is None:
        path = [] 
    result = None

    if tree["type"] == "folder":
        folder_name = fileMap[tree["id"]]["name"]
        
        if folder_name:
            path.append(folder_name)
            full_path = base_path + "/" + "/".join(path)
            if exec_callback:
                exec_callback(pod_name, ["mkdir", "-p", full_path])

        for node in tree.get("children", []):
            # 재귀 호출 시에도 callback 전달
            sub = create_file(pod_name, node, fileMap, run_code, base_path, path, exec_callback)
            if sub: result = sub
        
        if folder_name:
            path.pop()

    elif tree["type"] == "file":
        file_name = fileMap[tree["id"]]["name"]
        content = fileMap[tree["id"]].get("content", "")
        full_path = base_path + "/" + "/".join(path + [file_name])
        
        if run_code == tree["id"]:
            result = full_path
            
        # 작은따옴표(')가 내용에 있을 경우를 대비한 이스케이프
        safe_content = content.replace("'", "'\"'\"'")
        
        if exec_callback:
            cmd = ["bash", "-c", f"echo '{safe_content}' > '{full_path}'"]
            exec_callback(pod_name, cmd)

    return result
