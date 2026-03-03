import { useState, useMemo, useEffect } from 'react';
import {
  Search, Database, Target, Check, Copy, Trash2, Edit3, ClipboardCheck, Radio, Layers, Zap, RefreshCw, ArrowLeft, Sparkles, Bot
} from 'lucide-react';

// Props 인터페이스 정의
interface SegmentManagerProps {
  initialData: {
    TARGET_GROUPS: any[];
    RAW_DATA: any;
    STRATEGY?: string;
  };
  onBack?: () => void; // 뒤로가기 버튼 기능
}

export default function SegmentManager({ initialData, onBack }: SegmentManagerProps) {
  // Props로 받은 데이터가 없으면 빈 값 처리
  const { TARGET_GROUPS = [], RAW_DATA = {}, STRATEGY = "" } = initialData || {};

  // Master 타겟 추가
  const allTargetGroups = useMemo(() => {
    return [
      { id: 'master', name: 'MASTER: 통합 타겟팅', description: '전체 타겟 데이터 통합', icon: 'Layers' },
      ...TARGET_GROUPS
    ];
  }, [TARGET_GROUPS]);

  const [activeTargetId, setActiveTargetId] = useState(allTargetGroups[0]?.id || 'master');
  const [selectedSegmentsMap, setSelectedSegmentsMap] = useState<any>({});
  const [editableLogics, setEditableLogics] = useState<any>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [toast, setToast] = useState('');

  // activeTargetId가 데이터 변경 시 유효한지 확인
  useEffect(() => {
    if (allTargetGroups.length > 0 && !allTargetGroups.find(t => t.id === activeTargetId)) {
      setActiveTargetId(allTargetGroups[0].id);
    }
  }, [allTargetGroups, activeTargetId]);

  const currentTarget = allTargetGroups.find(t => t.id === activeTargetId) || { name: '전체 보기', description: '' };
  const isMasterView = activeTargetId === 'master';

  // ----------------------------------------------------------------------
  // [핵심 로직] 로직 텍스트 자동 생성 함수
  // 형식: 중분류_세그먼트1, 세그먼트2 ∪ 중분류2_세그먼트3
  // ----------------------------------------------------------------------
  const generateAutoLogic = (segments: any[]) => {
    if (!segments || segments.length === 0) return "";

    // 1. 중분류(cat) 기준으로 그룹화
    const grouped = segments.reduce((acc: any, s: any) => {
      const category = s.cat || '기타'; // 카테고리가 없을 경우 대비
      if (!acc[category]) acc[category] = [];
      acc[category].push(s.name);
      return acc;
    }, {});

    // 2. 그룹별 문자열 생성 후 ∪ 로 연결
    return Object.entries(grouped)
      .map(([cat, names]: [string, any]) => {
        // 같은 카테고리 내 아이템은 콤마로 연결
        const itemString = names.join(', ');
        return `${cat}_${itemString}`;
      })
      .join(' ∪ '); // 카테고리가 다르면 합집합 기호로 연결
  };

  const toggleSegment = (dmpKey: string, segment: any) => {
    setSelectedSegmentsMap((prev: any) => {
      const current = prev[dmpKey] || [];
      const isSelected = current.find((s: any) => s.id === segment.id);

      // 선택/해제 토글
      const next = isSelected
        ? current.filter((s: any) => s.id !== segment.id)
        : [...current, segment];

      // 로직 텍스트 자동 업데이트
      setEditableLogics((l: any) => ({ ...l, [dmpKey]: generateAutoLogic(next) }));

      return { ...prev, [dmpKey]: next };
    });
  };

  const copyToClipboard = (text: string, msg: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setToast(msg);
      setTimeout(() => setToast(''), 2000);
    });
  };

  // 통계 계산
  const masterSummary = useMemo(() => {
    let totalReach = 0;
    const fullLogicParts: string[] = [];

    Object.entries(RAW_DATA).forEach(([key, dmp]: [string, any]) => {
      const selections = selectedSegmentsMap[key] || [];
      const logic = editableLogics[key] || "";

      if (selections.length > 0 || logic.trim()) {
        // [수정] 모수 합산 시 숫자인 경우만 더하고, "없음"은 0 처리
        const dmpReachSum = selections.reduce((sum: number, s: any) => {
          const val = typeof s.reach === 'number' ? s.reach : 0;
          return sum + val;
        }, 0);

        // 중복 제거 감안하여 0.7 곱함 (임의 로직)
        const dmpReach = Math.floor(dmpReachSum * 0.7);
        totalReach += dmpReach;

        if (logic.trim()) {
          fullLogicParts.push(`[${dmp.name}] ${logic}`);
        }
      }
    });

    return { totalReach, fullLogic: fullLogicParts.join('\n') };
  }, [selectedSegmentsMap, editableLogics, RAW_DATA]);

  return (
    <div className="flex h-full bg-slate-50 overflow-hidden font-sans text-slate-900">
      {/* Sidebar */}
      <aside className="w-80 bg-white border-r border-slate-200 flex flex-col shrink-0">
        <div className="p-8 border-b border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-indigo-700">
              <Radio size={24} strokeWidth={3} className="animate-pulse" />
              <h1 className="font-black text-xl tracking-tighter uppercase italic">DMP Platform</h1>
            </div>
            {onBack && (
              <button onClick={onBack} className="p-2 hover:bg-slate-100 rounded-full text-slate-400">
                <ArrowLeft size={20} />
              </button>
            )}
          </div>
          <p className="text-[10px] text-slate-400 font-bold tracking-widest uppercase">Targeting Manager</p>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-2">
          {allTargetGroups.map((target: any) => {
            const isActive = activeTargetId === target.id;
            const isMaster = target.id === 'master';
            // 아이콘 처리: 문자열로 넘어올 경우 대응
            const IconComp = target.icon === 'Layers' ? Layers : Target;

            return (
              <button
                key={target.id}
                onClick={() => setActiveTargetId(target.id)}
                className={`w-full flex items-center gap-4 px-5 py-5 rounded-[1.5rem] transition-all group ${isActive
                  ? (isMaster ? 'bg-amber-500 text-white shadow-xl shadow-amber-100' : 'bg-indigo-950 text-white shadow-xl shadow-indigo-100')
                  : 'text-slate-500 hover:bg-slate-100'
                  }`}
              >
                <div className={`p-2 rounded-xl transition-all ${isActive ? 'bg-white/20' : 'bg-slate-50 group-hover:bg-white'}`}>
                  <IconComp size={18} className={isActive ? 'text-white' : 'text-slate-400'} />
                </div>
                <div className="text-left">
                  <div className="font-bold text-sm leading-tight">{target.name}</div>
                  <div className={`text-[10px] mt-1 leading-relaxed opacity-80 ${isActive ? 'text-white' : 'text-slate-400 line-clamp-2'}`}>
                    {target.description}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-24 bg-white border-b border-slate-200 flex items-center justify-between px-10 shrink-0">
          <div className="flex items-center gap-4">
            {isMasterView && <div className="w-2 h-10 bg-amber-400 rounded-full" />}
            <div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">{currentTarget?.name}</h2>
              {isMasterView && <p className="text-sm text-slate-400 font-medium">{currentTarget?.description}</p>}
            </div>
          </div>
          <div className="relative w-80">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
            <input
              type="text"
              placeholder="데이터 검색..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-6 py-3.5 bg-slate-100 border-none rounded-2xl text-sm focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
            />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-10 space-y-12 pb-32">
          {/* Target Definition Box (Selected Target Only) */}
          {!isMasterView && (
            <div className="bg-white rounded-[2.5rem] p-1 border-2 border-indigo-600 shadow-xl shadow-indigo-100/50 animate-in fade-in slide-in-from-top-4 duration-500">
              <div className="p-8 bg-indigo-600 rounded-[2.2rem] text-white">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-white/20 rounded-lg">
                    <Target size={20} />
                  </div>
                  <h3 className="text-lg font-black uppercase tracking-tight">Target Definition</h3>
                </div>
                <div className="space-y-2">
                  <h4 className="text-2xl font-black italic">{currentTarget?.name}</h4>
                  <p className="text-indigo-100 font-medium leading-relaxed">
                    {currentTarget?.description}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Creative Strategy Section */}
          {isMasterView && STRATEGY && (
            <div className="bg-white rounded-[2.5rem] p-10 border border-slate-200 shadow-sm animate-in fade-in slide-in-from-bottom-4 duration-700">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600">
                  <Sparkles size={20} />
                </div>
                <h3 className="text-xl font-black text-slate-800 tracking-tight">Creative Strategy Summary</h3>
              </div>
              <div className="p-8 bg-slate-50 rounded-[2rem] border border-slate-100 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-8 opacity-5">
                  <Bot size={120} />
                </div>
                <p className="text-lg font-medium text-slate-700 leading-relaxed relative z-10 italic">
                  "{String(STRATEGY)}"
                </p>
              </div>
            </div>
          )}

          {/* Master Summary */}
          {isMasterView && masterSummary.totalReach > 0 && (
            <div className="bg-indigo-950 rounded-[2.5rem] p-8 text-white flex flex-col md:flex-row justify-between items-center gap-8 shadow-2xl shadow-indigo-200 animate-in">
              <div className="flex items-center gap-6">
                <div className="w-16 h-16 bg-amber-400 rounded-2xl flex items-center justify-center text-indigo-950">
                  <Zap size={32} />
                </div>
                <div>
                  <h4 className="text-amber-400 text-[10px] font-black uppercase tracking-[0.2em] mb-1">Master Integrated Reach</h4>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-black italic">{masterSummary.totalReach.toLocaleString()}</span>
                    <span className="text-indigo-300 font-bold text-xs uppercase tracking-widest">ADID (x0.7)</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => copyToClipboard(`[MASTER 통합 전략]\n\n${masterSummary.fullLogic}\n\n총 도달: ${masterSummary.totalReach.toLocaleString()} ADID`, "마스터 통합 플랜 복사됨")}
                className="bg-white text-indigo-950 px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-amber-400 transition-all flex items-center gap-2"
              >
                <Copy size={16} /> Copy Full Plan
              </button>
            </div>
          )}

          {/* DMP Sections */}
          {Object.entries(RAW_DATA)
            .filter(([_, dmp]: any) => isMasterView || dmp.targets.includes(activeTargetId))
            .map(([dmpKey, dmpVal]: any) => {
              const selections = selectedSegmentsMap[dmpKey] || [];
              const logicText = editableLogics[dmpKey] || "";
              const items = dmpVal.items || [];

              const filteredItems = items.filter((item: any) => {
                const tArray = item.t || [];
                const targetMatch = isMasterView ? (tArray.some((t: string) => t !== '')) : tArray.includes(activeTargetId);
                const searchMatch = item.name.toLowerCase().includes(searchTerm.toLowerCase()) || item.cat.toLowerCase().includes(searchTerm.toLowerCase());
                return targetMatch && searchMatch;
              });

              // [수정] 개별 DMP 모수 계산 (문자열 '없음' 처리)
              const dmpReach = Math.floor(
                selections.reduce((sum: number, s: any) => {
                  const val = typeof s.reach === 'number' ? s.reach : 0;
                  return sum + val;
                }, 0) * 0.7
              );

              if (filteredItems.length === 0 && searchTerm !== "") return null;

              return (
                <section key={dmpKey} className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden animate-in">
                  <div className="px-10 py-7 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                    <div className="flex items-center gap-4">
                      <div className={`p-3 rounded-2xl shadow-lg ${isMasterView ? 'bg-amber-500' : 'bg-indigo-900'} text-white`}><Database size={20} /></div>
                      <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">{dmpVal.name}</h3>
                    </div>
                    <div className="bg-white px-5 py-2.5 rounded-xl border border-slate-200 shadow-sm text-right">
                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Calculated Reach</p>
                      <p className="text-lg font-black text-slate-900 font-mono">{dmpReach.toLocaleString()}</p>
                    </div>
                  </div>

                  {/* Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-50">
                          <th className="px-10 py-5 w-24 text-center">선택</th>
                          <th className="px-10 py-5 w-48">중분류</th>
                          <th className="px-10 py-5">세그먼트 명</th>
                          <th className="px-10 py-5 text-right w-48">기본 모수</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {filteredItems.map((item: any) => {
                          const isSelected = !!selections.find((s: any) => s.id === item.id);
                          return (
                            <tr key={item.id} onClick={() => toggleSegment(dmpKey, item)} className={`group cursor-pointer transition-all hover:bg-indigo-50/20 ${isSelected ? 'bg-indigo-50/40' : ''}`}>
                              <td className="px-10 py-4 text-center">
                                <div className={`mx-auto w-6 h-6 rounded-lg border-2 transition-all flex items-center justify-center ${isSelected ? (isMasterView ? 'bg-amber-500 border-amber-500 text-white' : 'bg-indigo-600 border-indigo-600 text-white') : 'bg-white border-slate-200 group-hover:border-indigo-400'}`}>
                                  {isSelected && <Check size={14} strokeWidth={4} />}
                                </div>
                              </td>
                              <td className="px-10 py-4 text-[11px] font-bold text-slate-400 uppercase">{item.cat}</td>
                              <td className={`px-10 py-4 text-sm tracking-tight ${isSelected ? 'text-slate-900 font-black' : 'text-slate-700 font-medium'}`}>{item.name}</td>

                              {/* [수정] 모수가 숫자면 콤마 찍고, 아니면("없음") 그대로 출력 */}
                              <td className="px-10 py-4 text-right font-mono text-xs text-slate-400">
                                {typeof item.reach === 'number' ? item.reach.toLocaleString() : item.reach}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Logic Editor */}
                  <div className="p-8 bg-slate-50/50 border-t border-slate-100">
                    <div className="flex flex-col gap-4">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                          <Edit3 size={14} className="text-indigo-600" /> {dmpVal.name} 로직 편집기
                        </div>
                        <button
                          onClick={() => setEditableLogics((l: any) => ({ ...l, [dmpKey]: generateAutoLogic(selections) }))}
                          className="text-[9px] flex items-center gap-1 text-slate-400 hover:text-indigo-600 font-bold transition-colors uppercase tracking-widest"
                        >
                          <RefreshCw size={10} /> Auto-Sync
                        </button>
                      </div>

                      <div className="flex flex-col lg:flex-row gap-4">
                        <textarea
                          value={logicText}
                          onChange={(e) => setEditableLogics((l: any) => ({ ...l, [dmpKey]: e.target.value }))}
                          placeholder="세그먼트를 선택하면 자동으로 로직이 생성됩니다 (직접 수정 가능)"
                          className="flex-1 p-6 bg-white border border-slate-200 rounded-3xl font-mono text-xs shadow-inner min-h-[90px] focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all resize-none leading-relaxed text-slate-900 font-bold"
                        />
                        <div className="flex lg:flex-col gap-2 shrink-0">
                          <button
                            onClick={() => copyToClipboard(`${dmpVal.name}: ${logicText}`, `${dmpVal.name} 복사됨`)}
                            disabled={!logicText}
                            className={`flex-1 lg:flex-none flex items-center justify-center gap-2 px-8 py-4 ${isMasterView ? 'bg-amber-500' : 'bg-indigo-950'} text-white rounded-2xl hover:opacity-90 disabled:opacity-50 transition-all text-[10px] font-black uppercase tracking-widest shadow-lg shadow-indigo-100`}
                          >
                            <Copy size={14} /> Copy
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); setSelectedSegmentsMap((prev: any) => ({ ...prev, [dmpKey]: [] })); setEditableLogics((prev: any) => ({ ...prev, [dmpKey]: "" })) }}
                            className="px-5 py-4 bg-white border border-slate-200 text-rose-500 rounded-2xl hover:bg-rose-50 transition-all shadow-sm"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
        </div>
      </main>

      {toast && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-10 py-5 rounded-full shadow-2xl flex items-center gap-4 z-[100] animate-in border border-white/10">
          <ClipboardCheck size={22} className="text-indigo-400" />
          <span className="text-sm font-black tracking-tight uppercase italic">{toast}</span>
        </div>
      )}
    </div>
  );
}