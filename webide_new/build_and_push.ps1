# Docker Hub 빌드 및 푸시 스크립트

$REGISTRY_USER = "ehgus8910"
$ORCHESTRATOR_IMAGE = "$REGISTRY_USER/webide-orchestrator:latest"
$FRONTEND_IMAGE = "$REGISTRY_USER/webide-frontend:latest"

Write-Host "1. 오케스트레이터(Backend) 빌드 중..."
docker build -t $ORCHESTRATOR_IMAGE ./orchestrator

Write-Host "2. 프론트엔드(Frontend) 빌드 중..."
docker build --no-cache -t $FRONTEND_IMAGE ./frontend

Write-Host "3. Docker Hub로 이미지 푸시 중... (시간이 걸릴 수 있습니다)"
docker push $ORCHESTRATOR_IMAGE
docker push $FRONTEND_IMAGE

Write-Host "완료! 이미지가 Docker Hub에 성공적으로 업로드되었습니다."