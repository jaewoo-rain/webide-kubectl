import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { clearAuth } from "../../store/userSlice";
import { loadProjects, setContainer } from "../../store/containerSlice";
import CreateProjectModal from "./CreateProjectModal";
import EditProjectModal from "./EditProjectModal";
import { useNavigate } from "react-router-dom";
import config from "../../store/config";


export default function Main({ onLoginClick }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user: userInfo } = useSelector((s) => s.user);
  const projects = useSelector((s) => s.container.projects);
  const isLoggedIn = !!token;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showProjectMenuId, setShowProjectMenuId] = useState(null);

  const fastApiBase = config.fastapiUrl;

  useEffect(() => {
    const closeMenu = () => setShowProjectMenuId(null);
    document.addEventListener('click', closeMenu);
    return () => document.removeEventListener('click', closeMenu);
  }, []);

  useEffect(() => {
    if (token) {
      setLoading(true);
      dispatch(loadProjects()).finally(() => setLoading(false));
    }
  }, [token, dispatch]);

  const openExisting = async (p) => {
    try {
      if (!token) return alert("로그인이 필요합니다.");
      if (!p.fullCid) return alert("프로젝트 ID를 찾을 수 없습니다. 새로고침 후 다시 시도해주세요.");
      
      const res = await axios.get(`${fastApiBase}/containers/${p.fullCid}/urls`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const { ws_url, vnc_url, cid } = res.data;
      dispatch(setContainer({
        cid: cid,
        wsUrl: ws_url,
        vncUrl: vnc_url,
        name: p.projectName || p.name,
        image: p.imageName || p.image,
        projectName: p.projectName,
      }));
      navigate(`/ide/${cid}`);
    } catch (e) {
      console.error("재접속 실패:", e?.response || e);
      alert(e?.response?.data?.detail || "재접속 중 오류가 발생했습니다.");
    }
  };

  const handleDeleteProject = async (p) => {
    if (!window.confirm(`정말로 '${p.projectName || p.name}' 프로젝트를 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`)) {
      return;
    }

    try {
      if (!token) return alert("로그인이 필요합니다.");
      if (!p.fullCid) return alert("프로젝트 ID를 찾을 수 없습니다.");

      await axios.delete(`${fastApiBase}/containers/${p.fullCid}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      alert("프로젝트가 성공적으로 삭제되었습니다.");
      dispatch(loadProjects()); // Refresh the project list

    } catch (e) {
      console.error("프로젝트 삭제 실패:", e?.response || e);
      alert(e?.response?.data?.detail || "프로젝트 삭제 중 오류가 발생했습니다.");
    }
  };

  const handleCreateProject = async ({ projectName, image }) => {
    try {
      if (!token) return alert("로그인이 필요합니다.");
      const body = { projectName, image: image?.trim() || "ide" };
      const res = await axios.post(`${fastApiBase}/containers`, body, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 201) {
        setIsModalOpen(false);
        await dispatch(loadProjects());
      }
    } catch (error) {
      console.error("프로젝트 생성 실패:", error?.response || error);
      alert(error?.response?.data?.detail || "생성 중 오류가 발생했습니다.");
    }
  };

  const handleEditProject = async ({ projectName }) => {
    if (!editingProject) return;

    try {
        const res = await axios.patch(
            `${fastApiBase}/containers/${editingProject.fullCid}`,
            { project_name: projectName },
            { headers: { Authorization: `Bearer ${token}` } }
        );

        if (res.status === 200) {
            alert("프로젝트 이름이 성공적으로 변경되었습니다.");
            setIsEditModalOpen(false);
            setEditingProject(null);
            dispatch(loadProjects());
        }
    } catch (error) {
        console.error("프로젝트 수정 실패:", error?.response || error);
        alert(error?.response?.data?.detail || "수정 중 오류가 발생했습니다.");
    }
  };

  const handleLogout = () => dispatch(clearAuth());

  const getRoleText = (role) => ({
    ROLE_FREE: "일반회원",
    ROLE_MEMBER: "멤버십회원",
    ROLE_ADMIN: "관리자",
  }[role] || "");

  return (
    <div className="flex flex-col items-center min-h-screen bg-gray-800 text-white p-4">
      <div className="absolute top-4 right-4 flex items-center">
        {isLoggedIn ? (
          <>
            {userInfo && <span className="mr-4 text-lg">{getRoleText(userInfo.role)}</span>}
            <button onClick={handleLogout} className="px-4 py-2 font-bold text-white bg-red-600 rounded-lg hover:bg-red-700">로그아웃</button>
          </>
        ) : (
          <button onClick={onLoginClick} className="px-4 py-2 font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700">로그인</button>
        )}
      </div>

      <div className="w-full max-w-5xl mt-24 text-center">
        <h1 className="text-5xl font-bold mb-12">
          {isLoggedIn && userInfo ? `${userInfo.username}님, 환영합니다!` : "환영합니다!"}
        </h1>

        <div className="flex justify-between items-center mb-6 px-2">
          <h2 className="text-3xl font-bold">내 프로젝트 목록</h2>
          {isLoggedIn && (
            <button onClick={() => setIsModalOpen(true)} className="px-6 py-3 font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700">
              프로젝트 생성하기
            </button>
          )}
        </div>

        {isLoggedIn && isModalOpen && (
          <CreateProjectModal onClose={() => setIsModalOpen(false)} onSubmit={handleCreateProject} />
        )}
        
        {isLoggedIn && isEditModalOpen && (
          <EditProjectModal
            project={editingProject}
            onClose={() => setIsEditModalOpen(false)}
            onSubmit={handleEditProject}
          />
        )}

        {loading ? (
          <p className="text-gray-400">불러오는 중...</p>
        ) : (projects || []).length === 0 ? (
          <p className="text-gray-400">프로젝트가 없습니다.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((p) => (
              <div
                key={p.fullCid || p.id}
                className="bg-gray-700 p-6 rounded-lg shadow-lg hover:bg-gray-600 transition-colors duration-300 flex flex-col justify-between text-left relative"
              >
                <div className="flex-grow cursor-pointer" onClick={() => openExisting(p)}>
                  <h3 className="text-2xl font-bold mb-2">{p.projectName || p.name}</h3>
                  <span className="inline-block bg-gray-500 text-white text-sm font-semibold px-3 py-1 rounded-full mb-4">
                    {p.language || p.imageName || p.image || "-"}
                  </span>
                  <div className="text-sm text-gray-400 mt-4">
                    <p>업데이트: {p.updatedAt ? new Date(p.updatedAt).toLocaleString() : "-"}</p>
                  </div>
                </div>

                <div className="flex justify-end items-center mt-4">
                  {showProjectMenuId === (p.fullCid || p.id) ? (
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingProject(p);
                          setIsEditModalOpen(true);
                          setShowProjectMenuId(null);
                        }}
                        className="px-3 py-1 text-sm bg-gray-600 hover:bg-gray-500 rounded text-white"
                      >
                        수정
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteProject(p);
                        }}
                        className="px-3 py-1 text-sm bg-red-600 hover:bg-red-500 rounded text-white"
                      >
                        삭제
                      </button>
                    </div>
                  ) : (
                    <button
                      className="text-gray-400 hover:text-white"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowProjectMenuId(showProjectMenuId === (p.fullCid || p.id) ? null : (p.fullCid || p.id));
                      }}
                    >
                      ...
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}