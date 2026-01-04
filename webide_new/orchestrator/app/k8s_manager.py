from kubernetes import client, config
from uuid import uuid4
from typing import Dict, Optional, Tuple
from app.config import KUBECONFIG_PATH, NAMESPACE, VNC_IMAGE, CONTAINER_PORT_NOVNC

class K8sManager:
    def __init__(self):
        self._load_config()
        self.core_v1 = client.CoreV1Api()

    def _load_config(self):
        print(f"DEBUG: Attempting to load kubeconfig from: {KUBECONFIG_PATH}")
        import os
        if not os.path.exists(KUBECONFIG_PATH):
            print(f"DEBUG: File does not exist at {KUBECONFIG_PATH}")
            # 표준 경로 확장이 실패할 경우 사용자를 위한 하드코딩된 경로로 대체합니다
            fallback_path = r"C:\Users\박도현\.kube\config"
            if os.path.exists(fallback_path):
                 print(f"DEBUG: Found at fallback path: {fallback_path}")
                 try:
                     config.load_kube_config(config_file=fallback_path)
                     print("DEBUG: Successfully loaded from fallback path")
                     return
                 except Exception as e:
                     print(f"DEBUG: Failed to load from fallback: {e}")
        
        try:
            config.load_kube_config(config_file=KUBECONFIG_PATH)
            print(f"Loaded kubeconfig from {KUBECONFIG_PATH}")
        except Exception as e:
            print(f"Failed to load kubeconfig: {e}")
            try:
                config.load_incluster_config()
            except:
                print("Could not load any K8s config.")

    def create_vnc_pod(self, username: str, project_name: str) -> Dict:

        # 고유 id 생성
        instance_id = uuid4().hex[:8]
        pod_name = f"{username}-{instance_id}"
        
        labels = {
            "app": "webide-vnc",
            "owner": username,
            "project": project_name,
            "instance": instance_id
        }

        # Pod 정의
        pod = client.V1Pod(
            metadata=client.V1ObjectMeta(name=pod_name, labels=labels),
            spec=client.V1PodSpec(
                containers=[
                    client.V1Container(
                        name="vnc",
                        image=VNC_IMAGE,
                        ports=[client.V1ContainerPort(container_port=CONTAINER_PORT_NOVNC)],
                        env=[
                            client.V1EnvVar(name="VNC_PASSWORD", value="0000"),
                            client.V1EnvVar(name="USER", value="root")
                        ]
                    )
                ]
            )
        )

        try:
            self.core_v1.create_namespaced_pod(namespace=NAMESPACE, body=pod)
            
            # 서비스 정의 (NodePort)
            service_name = f"{pod_name}-svc"
            service = client.V1Service(
                metadata=client.V1ObjectMeta(name=service_name, labels=labels),
                spec=client.V1ServiceSpec(
                    type="NodePort",
                    selector=labels,
                    ports=[
                        client.V1ServicePort(
                            port=CONTAINER_PORT_NOVNC,
                            target_port=CONTAINER_PORT_NOVNC,
                            # node_port=self._find_available_node_port() # 제거됨
                            # K8s가 무작위로 할당하도록 nodePort 필드 생략
                        )
                    ]
                )
            )
            # 간단한 NodePort 할당 (K8s가 자동으로 할당하도록 위임)
            # MVP의 경우 K8s가 할당하도록 둠
            # 이전 코드는 수동 범위를 사용했었음
            # 무작위 할당이 충돌 가능성이 낮아 더 안전함
            
            svc_resp = self.core_v1.create_namespaced_service(namespace=NAMESPACE, body=service)
            assigned_node_port = svc_resp.spec.ports[0].node_port

            return {
                "pod_name": pod_name,
                "service_name": service_name,
                "node_port": assigned_node_port,
                "status": "Created"
            }

        except Exception as e:
            print(f"Error creating pod/service: {e}")
            raise e



    def list_vnc_pods(self, username: str) -> list:
        # owner=username 라벨을 가진 모든 Pod 나열
        try:
            pods = self.core_v1.list_namespaced_pod(
                namespace=NAMESPACE,
                label_selector=f"owner={username}"
            )
            results = []
            for pod in pods.items:
                pod_name = pod.metadata.name
                node_port = self.get_pod_node_port(pod_name)
                
                results.append({
                    "containerId": pod_name,
                    "projectName": pod.metadata.labels.get("project", "Unknown"),
                    "status": pod.status.phase,
                    "node_port": node_port,
                    "created_at": pod.metadata.creation_timestamp
                })
            return results
        except Exception as e:
            print(f"Error listing pods: {e}")
            return []

    def get_pod_node_port(self, pod_name: str) -> Optional[int]:
        svc_name = f"{pod_name}-svc"
        try:
            svc = self.core_v1.read_namespaced_service(name=svc_name, namespace=NAMESPACE)
            return svc.spec.ports[0].node_port
        except:
            return None



    def exec_run(self, pod_name: str, command: list) -> str:
        from kubernetes.stream import stream
        try:
            resp = stream(
                self.core_v1.connect_get_namespaced_pod_exec,
                name=pod_name,
                namespace=NAMESPACE,
                command=command,
                stderr=True, stdin=False, stdout=True, tty=False,
                _preload_content=True
            )
            return resp if isinstance(resp, str) else ""
        except Exception as e:
            print(f"❌ [K8S EXEC ERROR] {pod_name}: {e}")
            return ""

k8s_manager = K8sManager()
