import { useState, useEffect } from "react";

export default function EditProjectModal({ project, onClose, onSubmit }) {
    const [projectName, setProjectName] = useState("");

    useEffect(() => {
        if (project) {
            setProjectName(project.projectName || project.name || "");
        }
    }, [project]);

    const handleSubmit = (e) => {
        e.preventDefault();
        onSubmit({ projectName });
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-20">
            <div className="bg-gray-700 p-8 rounded-lg shadow-lg w-full max-w-md">
                <h2 className="text-2xl font-bold mb-6 text-white">프로젝트 이름 수정</h2>
                <form onSubmit={handleSubmit}>
                    <div className="mb-4">
                        <label htmlFor="projectName" className="block text-white text-sm font-bold mb-2">
                            새 프로젝트 이름
                        </label>
                        <input
                            type="text"
                            id="projectName"
                            value={projectName}
                            onChange={(e) => setProjectName(e.target.value)}
                            className="w-full px-3 py-2 text-white bg-gray-800 rounded-lg focus:outline-none focus:shadow-outline"
                            required
                        />
                    </div>
                    <div className="flex justify-end">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 mr-2 font-bold text-gray-300 bg-gray-600 rounded-lg hover:bg-gray-500 focus:outline-none focus:shadow-outline"
                        >
                            취소
                        </button>
                        <button
                            type="submit"
                            className="px-4 py-2 font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 focus:outline-none focus:shadow-outline"
                        >
                            저장
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
