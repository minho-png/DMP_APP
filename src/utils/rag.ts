import { OllamaEmbeddings } from "@langchain/ollama";
import { openDB, IDBPDatabase } from 'idb';

/**
 * 인구통계 차단 및 Local Ollama 임베딩 기반 수동 RAG 엔진
 * path: src/utils/rag.ts
 */

export interface SegmentData {
  id: string;
  cat: string;
  name: string;
  reach: number;
  source: string;
  originalPath?: string[];
  embedding?: number[];
}

// [1] 유틸리티: 모수 데이터 파싱
function parseReach(data: any): number {
  let val = data.count || data.모수 || data.reach || data.value || 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    let numStr = val.replace(/[(),약개]/g, '').trim();
    let mult = numStr.includes('만') ? 10000 : numStr.includes('억') ? 100000000 : 1;
    numStr = numStr.replace(/[만억]/g, '');
    const parsed = parseFloat(numStr.replace(/,/g, ''));
    return isNaN(parsed) ? 0 : Math.floor(parsed * mult);
  }
  return 0;
}

// [2] 유틸리티: 인구통계 데이터 필터링
function isDemographic(path: string[], name: string): boolean {
  const pStr = path.join(' ');
  const nStr = name.trim();
  if (pStr.includes('인구통계') || pStr.includes('성별') || pStr.includes('연령') || pStr.includes('DEMO')) return true;
  if (pStr.includes('라이프 스테이지') && (nStr === '남성' || nStr === '여성' || nStr.includes('대'))) return true;
  if (['남성', '여성', '남자', '여자'].includes(nStr)) return true;
  if (/^[0-9]{1,2}대$/.test(nStr) || /^[0-9]{1,2}-[0-9]{1,2}세/.test(nStr)) return true;
  return false;
}

// [3] 벡터 유사도 계산 (Cosine Similarity)
function cosineSimilarity(vecA: number[], vecB: number[]): number {
  const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
  const magA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
  const magB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
  if (magA === 0 || magB === 0) return 0;
  return dotProduct / (magA * magB);
}

export class SegmentRAG {
  private segments: SegmentData[] = [];
  private embeddings: OllamaEmbeddings | null = null;
  private isLoaded: boolean = false;
  private dbName = 'dmp_rag_db';
  private storeName = 'segments';

  private async openDB(): Promise<IDBPDatabase> {
    return openDB(this.dbName, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('segments')) {
          db.createObjectStore('segments', { keyPath: 'id' });
        }
      },
    });
  }

  async initialize() {
    if (this.isLoaded) return;

    // Local Ollama Initialization
    this.embeddings = new OllamaEmbeddings({
      model: "bge-m3",
      baseUrl: "http://127.0.0.1:11434",
    });

    const sources = [
      { url: '/skp표준.jsonl', name: 'SKP', prefix: 'skp' },
      { url: '/Lotte.jsonl', name: 'Lotte', prefix: 'lt' },
      { url: '/KB_DMP.jsonl', name: 'KB', prefix: 'kb' },
      { url: '/TG360_data.jsonl', name: 'TG360', prefix: 'tg' },
      { url: '/wifi.jsonl', name: 'WIFI', prefix: 'wf' }
    ];

    try {
      const db = await this.openDB();
      const allSegments: SegmentData[] = [];

      for (const source of sources) {
        console.log(`⏳ [RAG] '${source.name}' 데이터 확인 중...`);

        let cachedSegments = await db.getAll(this.storeName);
        let sourceSegments = cachedSegments.filter((s: SegmentData) => s.source === source.name);

        if (sourceSegments.length > 0) {
          console.log(`✅ [RAG] '${source.name}' 캐시 로드됨: ${sourceSegments.length}개`);
          allSegments.push(...sourceSegments);
          continue;
        }

        console.log(`ℹ️ [RAG] '${source.name}' 캐시 없음. 다운로드 및 임베딩 생성 시작...`);
        const response = await fetch(source.url);
        if (!response.ok) {
          console.warn(`⚠️ [RAG] '${source.url}' 로드 실패`);
          continue;
        }

        const text = await response.text();
        const lines = text.trim().split('\n');
        const newSegments: SegmentData[] = [];
        let idCounter = 1;

        for (const line of lines) {
          if (!line.trim() || line.startsWith('[source')) continue;
          try {
            const jsonMatch = line.match(/\{.*\}/);
            if (!jsonMatch) continue;
            const data = JSON.parse(jsonMatch[0]);
            const path = data.path || data.hierarchy || [];
            const name = (data.name || data.segment_name || data.item || '').trim();

            if (name && !isDemographic(path, name)) {
              newSegments.push({
                id: `${source.prefix}_${idCounter++}`,
                cat: (path.length > 0 ? path[path.length - 1] : (data.category || '기타')),
                name: name.replace(/^\d+\./, ''),
                reach: parseReach(data),
                source: source.name,
                originalPath: path
              });
            }
          } catch (e) { }
        }

        if (newSegments.length > 0) {
          const textsToEmbed = newSegments.map(s => `카테고리: ${s.originalPath?.join(' > ')} / 세그먼트명: ${s.name}`);
          console.log(`⏳ [RAG] '${source.name}' 임베딩 생성 중 (${newSegments.length}개)...`);

          // Optimization: Batch Processing
          const BATCH_SIZE = 50;
          const embeddedVectors: number[][] = [];

          for (let i = 0; i < textsToEmbed.length; i += BATCH_SIZE) {
            const chunk = textsToEmbed.slice(i, i + BATCH_SIZE);
            console.log(`  ... [${source.name}] Batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(textsToEmbed.length / BATCH_SIZE)} 처리 중 (${chunk.length} items)`);
            const chunkEmbeddings = await this.embeddings.embedDocuments(chunk);
            embeddedVectors.push(...chunkEmbeddings);
          }

          console.log(`✅ [RAG] '${source.name}' 임베딩 완료.`);

          const segmentsWithEmbeddings = newSegments.map((seg, i) => ({
            ...seg,
            embedding: embeddedVectors[i]
          }));

          // Save to DB
          const tx = db.transaction(this.storeName, 'readwrite');
          const store = tx.objectStore(this.storeName);
          await Promise.all(segmentsWithEmbeddings.map(seg => store.put(seg)));
          await tx.done;
          console.log(`💾 [RAG] '${source.name}' 저장 완료.`);

          allSegments.push(...segmentsWithEmbeddings);
        }
      }

      this.segments = allSegments;
      this.isLoaded = true;
      console.log(`✅ [RAG] 전체 초기화 완료: 총 ${this.segments.length}개 세그먼트 로드됨.`);

    } catch (error) {
      console.error("❌ [RAG] 초기화 중 오류:", error);
    }
  }

  async search(query: string, limit: number = 20, minSimilarity: number = 0.0): Promise<SegmentData[]> {
    if (!this.isLoaded || !this.embeddings) return [];

    const queryVector = await this.embeddings.embedQuery(query);
    console.log(`🔍 [RAG] 검색어 임베딩 완료 & 유사도 검색 수행 (Min Sim: ${minSimilarity})`);

    return this.segments
      .map(seg => ({
        segment: seg,
        similarity: seg.embedding ? cosineSimilarity(queryVector, seg.embedding) : 0
      }))
      .filter(item => item.similarity >= minSimilarity)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit)
      .map(res => res.segment);
  }
}

export const ragEngine = new SegmentRAG();