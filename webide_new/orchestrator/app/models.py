from pydantic import BaseModel
from typing import Optional, Dict



class CodeRequest(BaseModel):
    code: str
    language: str = "python"
    container_id: str
    tree: Dict
    fileMap: Dict
    run_code: str
    session_id: str
