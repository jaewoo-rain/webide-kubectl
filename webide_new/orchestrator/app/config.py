import os

# K8s Config
KUBECONFIG_PATH = os.path.join(os.path.expanduser("~"), ".kube", "config")

# Web IDE Settings
NAMESPACE = "webide-net"
VNC_IMAGE = "jaewoo6257/vnc:1.0.0"
WORKSPACE_PATH = "/opt/workspace"

# Container Resources
CONTAINER_PORT_VNC = 5901
CONTAINER_PORT_NOVNC = 6081
