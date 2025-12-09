import React from "react";

export default function GuiOverlay({ onClose, url }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      {/* 바깥 클릭 막기용 래퍼 */}
      <div className="relative max-h-[90vh] max-w-[90vw] flex flex-col rounded-2xl border border-[#3F3F46] bg-[#18181B] shadow-[0_20px_60px_rgba(0,0,0,0.7)] overflow-hidden">
        {/* 상단 헤더 */}
        <div className="flex items-center justify-between px-4 py-2 bg-[#27272A] border-b border-[#3F3F46]">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 mr-2">
              <span className="h-3 w-3 rounded-full bg-[#FF5F57]" />
              <span className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
              <span className="h-3 w-3 rounded-full bg-[#28C840]" />
            </div>
            <span className="text-sm font-medium text-[#E5E5E5]">
              GUI 애플리케이션 실행 중
            </span>
          </div>

          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#D4D4D4] transition hover:bg-[#4B5563] hover:text-white"
          >
            <i className="ri-close-line text-lg" />
          </button>
        </div>

        {/* 상태 바 */}
        <div className="flex items-center justify-between px-4 py-2 text-xs text-[#A1A1AA] bg-[#1F2933] border-b border-[#374151]">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>GUI 연결됨</span>
          </div>
          <div className="truncate max-w-[260px] text-right">
            <span className="mr-1 text-[#9CA3AF]">URL:</span>
            <span className="truncate text-[#E5E7EB]">{url}</span>
          </div>
        </div>

        {/* 본문 : 스크롤 가능 + 가운데 정렬 */}
        <div className="flex-1 bg-[#050816] flex items-center justify-center p-4 overflow-auto">
          <div className="relative rounded-xl bg-[#0B1120] border border-[#374151] p-3 shadow-inner">
            {/* 안내 말풍선 */}
            <div className="absolute left-3 top-3 z-10 rounded-lg bg-black/80 px-3 py-2 text-[11px] leading-relaxed text-[#E5E5E5] shadow-lg">
              <div className="font-semibold mb-1 text-white">GUI 실행중!</div>
              <div className="text-[#A1A1AA]">
                현재 컨테이너 내부에서 실행 중인{" "}
                <span className="text-emerald-400">noVNC 화면</span>입니다.
                작업을 마쳤다면 우측 상단 닫기 버튼으로 창을 닫을 수 있어요.
              </div>
            </div>

            <h1 className="text-xl mb-4 text-center text-white">
              GUI 실행중!
              <iframe
                style={{
                  width: "1024px",
                  height: "700px",
                }}
                src={url}
              ></iframe>
            </h1>
          </div>
        </div>

        {/* 하단 툴바 */}
        <div className="flex items-center justify-between px-4 py-2 text-xs bg-[#18181B] border-t border-[#27272A] text-[#9CA3AF]">
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-8 rounded-full bg-emerald-500/70" />
          </span>
          <button
            onClick={onClose}
            className="rounded-md border border-[#4B5563] px-3 py-1 text-[11px] text-[#E5E7EB] hover:bg-[#1F2933] transition"
          >
            창 닫기
          </button>
        </div>
      </div>
    </div>
  );
}
