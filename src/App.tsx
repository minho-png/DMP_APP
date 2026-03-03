import { useState } from 'react';
import { MessageSquare, List } from 'lucide-react';
import ChatBot from './components/ChatBot';
import TargetList from './components/TargetList';
import SegmentManager from './components/SegmentManager';
import { storage } from './utils/storage';

type ViewState = 'chat' | 'target_list' | 'target_detail';

function App() {
  const [view, setView] = useState<ViewState>('chat');
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);

  // 상세 보기 핸들러 (리스트 -> 상세)
  const handleSelectTarget = (id: string) => {
    setSelectedTargetId(id);
    setView('target_detail');
  };

  // 챗봇에서 결과 바로가기 핸들러
  const handleGoToResult = (id: string) => {
    setSelectedTargetId(id);
    setView('target_detail');
  };

  // 상세 화면 렌더링용 데이터 가져오기
  const getDetailData = () => {
    if (!selectedTargetId) return null;
    const item = storage.getById(selectedTargetId);
    return item ? item.data : null;
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-100 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="bg-white h-16 border-b border-slate-200 flex items-center justify-between px-6 shrink-0 z-50 shadow-sm relative">
        <div className="flex items-center gap-2">
           <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-black italic">D</div>
           <span className="font-bold text-slate-800 text-lg">DMP Analysis</span>
        </div>

        {/* Menu Toggle Button (Top Right) */}
        <div className="flex bg-slate-100 p-1 rounded-xl">
            <button 
                onClick={() => setView('chat')}
                className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${view === 'chat' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
                <MessageSquare size={16} /> Chat
            </button>
            <button 
                onClick={() => setView('target_list')}
                className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${view.includes('target') ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
                <List size={16} /> Targets
            </button>
        </div>
      </header>

      {/* Content Area */}
      <div className="flex-1 overflow-hidden relative">
        
        {/* View 1: ChatBot */}
        {view === 'chat' && (
            <ChatBot onGoToResult={handleGoToResult} />
        )}

        {/* View 2: Target List */}
        {view === 'target_list' && (
            <TargetList onSelectTarget={handleSelectTarget} />
        )}

        {/* View 3: Target Detail (SegmentManager) */}
        {view === 'target_detail' && (
            <div className="h-full w-full absolute top-0 left-0 z-10 bg-white animate-in slide-in-from-right duration-300">
                {selectedTargetId && (
                    <SegmentManager 
                        initialData={getDetailData() || { TARGET_GROUPS: [], RAW_DATA: {} }} 
                        onBack={() => setView('target_list')}
                    />
                )}
            </div>
        )}

      </div>
    </div>
  );
}

export default App;