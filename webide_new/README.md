# Web IDE New (K8s Native)

Docker Hub를 활용한 쿠버네티스 네이티브 Web IDE MVP 프로젝트입니다.
기존의 복잡한 연결 방식을 단순화하여, 이미지 빌드/푸시 후 K8s에서 받아가는 표준적인 방식을 따릅니다.

## 배포 및 실행 흐름 (Deployment Flow)

전체 시스템은 다음과 같은 순서로 배포되고 실행됩니다.

1.  **이미지 빌드 및 배포 (Local -> Docker Hub)**
    *   사용자의 로컬(Windows) 환경에서 Backend와 Frontend 코드를 Docker 이미지로 빌드합니다.
    *   빌드된 이미지를 `ehgus8910` Docker Hub 레포지토리로 푸시합니다.
    *   실행 스크립트: `./build_and_push.ps1`

2.  **쿠버네티스 배포 (Local -> Remote K8s)**
    *   로컬에서 `kubectl` 명령어를 통해 리모트 리눅스 서버(192.168.0.2)에 배포 명령을 내립니다.
    *   **주의**: 윈도우 사용자명(박도현) 인코딩 문제로 인해, 프로젝트 폴더 내의 `kubeconfig` 파일을 직접 지정해야 합니다.
    *   실행 명령어: 
        ```powershell
        kubectl apply -f k8s-manifests/webide.yaml --kubeconfig=./kubeconfig
        ```

3.  **서비스 접속 (User -> Remote K8s)**
    *   배포가 완료되면 브라우저를 통해 Web IDE에 접속합니다.
    *   **Frontend**: [http://192.168.0.2:30090](http://192.168.0.2:30090) (NodePort 30090)
    *   **Architecture**:
        *   Frontend는 Backend API (`:30080`)를 호출하여 컨테이너 생성 요청을 보냅니다.
        *   Backend는 K8s API를 통해 실제 작업용 Pod(VNC 환경)를 생성합니다.

## 개발 가이드

### 1. 전제 조건 (Prerequisites)
*   **Docker Desktop**: 실행 중이어야 하며, `docker login`이 되어 있어야 합니다.
*   **kubectl**: 리모트 서버(192.168.0.2)와 연결 설정이 되어 있어야 합니다.

### 2. 코드 수정 후 배포 방법
코드를 수정했다면 다음 두 단계를 수행하면 반영됩니다.

**1단계: 빌드 및 푸시**
```powershell
./build_and_push.ps1
```

### 3. 편리한 사용을 위한 팁 (선택 사항)
매번 `--kubeconfig=./kubeconfig`를 입력하기 귀찮다면, 아래 명령어로 환경변수를 설정하세요.
(현재 PowerShell 창에서만 유효합니다)

```powershell
$env:KUBECONFIG="C:\Users\박도현\Desktop\webide\webide_new\kubeconfig"
```


### 4. 로그 확인 (Debugging)
백엔드(FastAPI)에서 무슨 일이 일어나는지 보고 싶다면:

```powershell
# 실시간 로그 확인 (-f 옵션)
kubectl logs -l app=webide-orchestrator -n webide-net -f --kubeconfig=./kubeconfig
```
