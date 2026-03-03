import { useState, useRef, useEffect } from 'react';
import { Send, Bot, Loader2, Sparkles, ArrowRight } from 'lucide-react';
import { callLLM } from '../utils/llm';
import { ragEngine, SegmentData } from '../utils/rag';
import { extractDataFromResponse, standardizeSegments } from '../utils/dataProcessor';
import { storage } from '../utils/storage';

export default function ChatBot({ onGoToResult }: { onGoToResult: (id: string) => void }) {
  // [Modified] Normalization rules are now applied in code (Step 5), so we remove them from the prompt.
  const outputTemplate = `{
  "TARGET_GROUPS": [ { "id": "t1", "name": "타겟명", "description": "타겟 정의..." } ],
  "RAW_DATA": {
    "SKP_Data": { "items": [] }, "Lotte_Data": { "items": [] }, "KB_Data": { "items": [] }, "TG360_Data": { "items": [] }, "WIFI_Data": { "items": [] }
  }
}`;

  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ragEngine.initialize().then(() => {
      setMessages([{ role: 'assistant', content: "DMP 분석 준비 완료. 타겟을 입력해주세요." }]);
    });
  }, []);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    const userQuery = input;
    setMessages(prev => [...prev, { role: 'user', content: userQuery }]);
    setInput(''); setIsLoading(true);

    try {
      setLoadingStep('크리에이티브 타겟 전략 수립 중...');
      const strategyPrompt = `"${userQuery}"에 대한 마케팅 전략을 수립하고, 이를 바탕으로 3~5개의 핵심 타겟 그룹을 정의하세요.
결과는 반드시 아래 JSON 형식을 포함해야 합니다:
{
  "strategy": "전체 페르소나 및 크리에이티브 메시지 요약",
  "targets": [
    { "id": "t1", "name": "타겟 명칭", "description": "타겟의 라이프스타일 및 선정 이유 (상세히)" }
  ]
}
한국어로 정교하게 작성해줘.`;

      const strategyResRaw = await callLLM([{ role: 'user', content: strategyPrompt }]);
      console.log("🧠 [Creative Strategy via Gemini]:", strategyResRaw.content);

      // JSON 추출 (strategy & targets)
      const strategyData = extractDataFromResponse(strategyResRaw.content) as any;
      const strategySummary = strategyData?.STRATEGY || strategyData?.strategy || strategyResRaw.content;
      const targetGroups = strategyData?.TARGET_GROUPS || strategyData?.targets || [];

      // [Step 2] Industry & Brand Extraction
      setLoadingStep('관련 업종 및 브랜드 분석 중...');
      const brandRes = await callLLM([{
        role: 'user',
        content: `"${userQuery}"와 관련된 구체적인 "브랜드명(업종)"을 10개 나열해. 결과는 쉼표로만 구분해.`
      }]);

      const brandListRaw = brandRes.content.split(',').map(s => s.trim()).filter(s => s.length > 0);
      const brandsData = brandListRaw.map(item => {
        const match = item.match(/^(.*?)\((.*?)\)$/);
        return {
          full: item,
          brand: match ? match[1].trim() : item,
          industry: match ? match[2].trim() : "관련 업종"
        };
      });

      const industries = Array.from(new Set(brandsData.map(b => b.industry))).join(' ');

      setLoadingStep('RAG 탐색 키워드 생성 중...');
      const keywordsRes = await callLLM([{
        role: 'user',
        content: `전략: "${strategySummary}"\n이 타겟들을 데이터베이스에서 찾기 위한 가장 효과적인 행동/관심사 키워드 20개를 생성해. (콤마로 구분)`
      }]);

      // [Step 4] RAG Search
      const queryStr = `${userQuery} ${strategySummary} ${industries} ${keywordsRes.content}`;
      setLoadingStep('로컬 DMP 데이터 검색 중...');
      const relevantRaw: SegmentData[] = await ragEngine.search(queryStr, 600, 0.4);
      const relevant = standardizeSegments(relevantRaw);

      const groups: Record<string, SegmentData[]> = { SKP: [], Lotte: [], KB: [], TG360: [], WIFI: [] };
      const seenNames = new Set<string>();

      relevant.forEach((item: SegmentData) => {
        if (!seenNames.has(item.name)) {
          const sourceKey = item.source as keyof typeof groups;
          // [임시] DMP 별 3개로 제한
          if (groups[sourceKey] && groups[sourceKey].length < 3) {
            groups[sourceKey].push(item);
            seenNames.add(item.name);
          }
        }
      });

      // [Step 5] WIFI Logic (Respecting 3 items limit)
      if (brandsData.length > 0) {
        for (const item of brandsData) {
          if (groups.WIFI.length >= 3) break;
          if (!seenNames.has(item.brand)) {
            const idx = brandsData.indexOf(item);
            groups.WIFI.unshift({
              id: `wf_gen_${idx}`, cat: item.industry, name: item.brand,
              reach: 100000 + (Math.floor(Math.random() * 500000)), source: 'WIFI'
            });
            seenNames.add(item.brand);
          }
        }
      }

      const contextMessage = Object.entries(groups)
        .filter(([_, items]) => items.length > 0)
        .map(([src, items]) => `### ${src}:\n` + items.map(i => `- ID:"${i.id}", Name:"${i.name}", Reach:${i.reach}, Path:"${i.cat}"`).join('\n'))
        .join('\n\n');

      setLoadingStep('최종 데이터 매핑 및 결과 생성 중...');
      const finalSystemPrompt = `DMP 전문가로서 제공된 데이터를 매핑하여 최종 JSON을 생성하세요.
이미 데이터 정규화는 완료되었습니다. 제공된 세그먼트들을 적절한 타겟 ID에 할당하세요.
JSON 형식만 반환하며, 마크다운 코드 블록(\`\`\`)을 사용하지 마세요.`;

      // [Final Step] Ollama/Gemini handles the bulk mapping based on Creative Strategy
      const finalMappingRes = await callLLM(
        [
          { role: 'system', content: finalSystemPrompt },
          {
            role: 'user', content: `[전략 정보]
요약: ${strategySummary}
타겟 그룹 정의: ${JSON.stringify(targetGroups)}

[후보 데이터]
${contextMessage}

위 기획안의 "id"별로 가장 연관성 높은 데이터들을 찾아 "RAW_DATA" 구조로 매핑해서 최종 JSON을 완성해줘.
반드시 "STRATEGY" 필드에 위의 요약을 포함하고, "TARGET_GROUPS"에는 상세 설명이 포함된 전체 타겟 배열을 넣어줘.
포맷:
{
  "STRATEGY": "${strategySummary}",
  "TARGET_GROUPS": ${JSON.stringify(targetGroups)},
  "RAW_DATA": { "SKP_Data": { "items": [...] }, ... }
}`
          }
        ],
        // Gemini 2.5 Flash Lite 사용 (상향된 8192 토큰 제한 적용됨)
        { provider: 'google' }
      );

      console.log("🤖 [Final LLM Response]:", finalMappingRes.content);

      if (finalMappingRes.content) {
        const extracted = extractDataFromResponse(finalMappingRes.content);
        console.log("📂 [Extracted Data]:", extracted);

        if (extracted && extracted.TARGET_GROUPS.length > 0) {
          const savedId = storage.save(userQuery, extracted);
          console.log("💾 [Data Saved]: ID =", savedId);
          setMessages(prev => [...prev, {
            role: 'assistant', content: '전략 수립이 완료되었습니다.',
            customRender: (
              <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-6 space-y-4">
                <div className="space-y-3">
                  <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">수립된 타겟 그룹</p>
                  <div className="grid gap-2">
                    {extracted.TARGET_GROUPS?.map((t: any) => (
                      <div key={t.id} className="bg-white/60 p-3 rounded-xl border border-indigo-100/50">
                        <div className="font-bold text-xs text-indigo-900">{t.name}</div>
                        <div className="text-[10px] text-slate-500 line-clamp-1">{t.description}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <button onClick={() => onGoToResult(savedId)} className="w-full bg-indigo-600 text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100">
                  결과 확인하기 <ArrowRight size={16} />
                </button>
              </div>
            )
          }]);
        } else {
          console.warn("⚠️ [Extraction Failed] or No Target Groups found.");
          setMessages(prev => [...prev, { role: 'assistant', content: "전략을 수립했지만 유효한 타겟 데이터를 추출하지 못했습니다. 다시 시도해주세요." }]);
        }
      }
    } catch (e) {
      console.error("❌ [Error in ChatBot]:", e);
      setMessages(prev => [...prev, { role: 'assistant', content: "분석 중 오류가 발생했습니다." }]);
    } finally {
      setIsLoading(false);
      setLoadingStep('');
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      <div className="p-6 border-b bg-white flex items-center gap-3">
        <Sparkles size={20} className="text-indigo-600" />
        <h2 className="font-bold text-slate-800">Advanced DMP Analyst</h2>
      </div>
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`p-4 rounded-2xl max-w-[85%] ${msg.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-white border'}`}>
              {msg.customRender || <div className="text-sm whitespace-pre-wrap">{msg.content}</div>}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex gap-3 items-center animate-pulse">
            <Loader2 className="animate-spin text-indigo-400" size={18} />
            <span className="text-xs text-slate-400 font-bold uppercase">{loadingStep}</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      <div className="p-6 bg-white border-t flex gap-2">
        <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSend()} className="flex-1 p-4 bg-slate-50 border rounded-2xl text-sm" placeholder="타겟 입력..." disabled={isLoading} />
        <button onClick={handleSend} disabled={isLoading || !input.trim()} className="p-4 bg-indigo-600 text-white rounded-2xl transition-all"><Send size={20} /></button>
      </div>
    </div>
  );
}