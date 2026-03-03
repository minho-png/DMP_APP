import React, { useEffect, useState } from 'react';
import { storage, SavedSegment } from '../utils/storage';
import { Target, Clock, ArrowRight, Trash2 } from 'lucide-react';

interface TargetListProps {
  onSelectTarget: (id: string) => void;
}

export default function TargetList({ onSelectTarget }: TargetListProps) {
  const [list, setList] = useState<SavedSegment[]>([]);

  useEffect(() => {
    setList(storage.getAll());
  }, []);

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm('정말 삭제하시겠습니까?')) {
      storage.delete(id);
      setList(storage.getAll());
    }
  };

  return (
    <div className="h-full bg-slate-50 flex flex-col p-8 overflow-y-auto">
      <div className="mb-8">
        <h2 className="text-2xl font-black text-slate-800">Saved Target Groups</h2>
        <p className="text-slate-500 mt-2">생성된 세그먼트 전략 히스토리입니다.</p>
      </div>

      {list.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
          <Target size={48} className="mb-4 opacity-20" />
          <p>저장된 타겟이 없습니다.</p>
          <p className="text-sm">챗봇에서 새로운 타겟을 생성해보세요.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {list.map((item) => (
            <div 
              key={item.id}
              onClick={() => onSelectTarget(item.id)}
              className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm hover:shadow-xl hover:border-indigo-200 transition-all cursor-pointer group relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-opacity">
                 <button 
                  onClick={(e) => handleDelete(e, item.id)}
                  className="p-2 bg-slate-100 hover:bg-rose-100 text-slate-400 hover:text-rose-500 rounded-full"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 mb-4 group-hover:scale-110 transition-transform">
                <Target size={24} />
              </div>
              
              <h3 className="font-bold text-lg text-slate-800 mb-2 line-clamp-2 leading-tight">
                {item.title}
              </h3>
              
              <div className="flex items-center text-xs text-slate-400 gap-2 mb-6">
                <Clock size={12} />
                {new Date(item.timestamp).toLocaleString()}
              </div>

              <div className="flex items-center text-sm font-bold text-indigo-600 gap-1 group-hover:translate-x-2 transition-transform">
                View Details <ArrowRight size={14} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}