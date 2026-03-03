/**
 * path: src/utils/dataProcessor.ts
 */
export interface ProcessedData {
  TARGET_GROUPS: any[];
  RAW_DATA: any;
  STRATEGY?: string;
}

const DMP_NAMES: { [key: string]: string } = {
  SKP_Data: 'SKP (SK Planet)', Lotte_Data: 'Lotte (L.Point)',
  KB_Data: 'KB (국민카드)', TG360_Data: 'TG360', WIFI_Data: 'WIFI (위치기반)'
};

export function normalizeData(data: any): ProcessedData | null {
  if (!data) return null;
  const requiredKeys = ['SKP_Data', 'Lotte_Data', 'KB_Data', 'TG360_Data', 'WIFI_Data'];

  // Handle empty or missing TARGET_GROUPS (Support both TARGET_GROUPS and targets)
  let rawTargetGroups = data.TARGET_GROUPS || data.targets || [];
  if (!Array.isArray(rawTargetGroups)) rawTargetGroups = [];

  if (rawTargetGroups.length === 0) {
    rawTargetGroups = [{ id: 't1', name: '전체 타겟', description: '생성된 모든 세그먼트를 포함하는 기본 타겟입니다.' }];
  }

  const rawRawData = data.RAW_DATA || {};
  let strategy = data.STRATEGY || data.strategy || "";
  if (typeof strategy === 'object') strategy = JSON.stringify(strategy);

  const normalizedTargets = rawTargetGroups.map((t: any, idx: number) => {
    const isTObj = typeof t === 'object' && t !== null;
    let desc = isTObj ? (t.description || t.Description || "") : "";
    if (typeof desc === 'object') desc = JSON.stringify(desc);

    return {
      ...t,
      id: isTObj ? (t.id || t.ID || `t${idx + 1}`) : `t${idx + 1}`,
      name: isTObj ? (t.name || t.Name || `Target ${idx + 1}`) : `Target ${idx + 1}`,
      description: String(desc),
      icon: isTObj ? (t.icon || 'Target') : 'Target'
    };
  });
  const targetIds = normalizedTargets.map((t: any) => t.id);
  const normalizedRawData: any = {};

  requiredKeys.forEach((key) => {
    const dmpEntry = rawRawData[key] || { items: [] };
    const items = Array.isArray(dmpEntry) ? dmpEntry : (dmpEntry.items || []);
    normalizedRawData[key] = {
      name: DMP_NAMES[key] || key,
      targets: targetIds,
      items: items.map((item: any, idx: number) => {
        const isObj = typeof item === 'object' && item !== null;

        // Robust key mapping (case-insensitive and aliases)
        const id = isObj ? (item.id || item.ID || `${key}_${idx}`) : `${key}_${idx}`;
        const cat = isObj ? (item.cat || item.Path || item.PathName || item.Category || '기타') : '기타';
        const name = isObj ? (item.name || item.Name || String(item)) : String(item);
        let reachVal = isObj ? (item.reach ?? item.Reach ?? 0) : 0;

        if (typeof reachVal === 'string' && reachVal !== "없음") {
          const parsed = parseInt(reachVal.replace(/,/g, ''));
          reachVal = isNaN(parsed) ? reachVal : parsed;
        }
        return {
          id,
          cat,
          name,
          reach: reachVal,
          t: isObj ? (item.t || targetIds) : targetIds
        };
      })
    };
  });
  return { TARGET_GROUPS: normalizedTargets, RAW_DATA: normalizedRawData, STRATEGY: strategy };
}

export function extractDataFromResponse(response: string): ProcessedData | null {
  const clean = response.replace(/```(?:javascript|js|ts|json)?/gi, '').replace(/```/g, '').trim();
  try {
    const first = clean.indexOf('{'), last = clean.lastIndexOf('}');
    if (first !== -1 && last !== -1) {
      const json = clean.substring(first, last + 1);
      try { return normalizeData(JSON.parse(json)); }
      catch (e) { return normalizeData(new Function(`return ${json}`)()); }
    }
  } catch (e) { }
  return null;
}

/**
 * [Step 5] Standardize Segment Data
 * - Applies strict category mapping rules based on source and keywords.
 * - Removes leading numbering from names.
 * - Preserves original segments for specific sources unless defined otherwise.
 */
export function standardizeSegments(segments: any[]): any[] {
  return segments.map(seg => {
    let newCat = seg.cat;
    const pathStr = (seg.originalPath || []).join(' ');
    // Remove leading numbering (e.g., "1. ", "01. ", "1.", "1) ")
    const rawName = seg.name || '';
    const cleanName = rawName.replace(/^[\d]+\.?\s?/, '').replace(/^\.\s?/, '').trim();

    // Default to original path content if available, instead of '기타' or pre-processed cat
    // unless a specific rule overrides it below.
    if (seg.originalPath && seg.originalPath.length > 0) {
      newCat = seg.originalPath.join(' > ');
    }

    // 1. SKP (SK Planet)
    if (seg.source === 'SKP') {
      if (pathStr.includes('쇼핑')) newCat = "11번가 쇼핑 관심사 (구매/조회/장바구니)";
      else if (pathStr.includes('목적지')) newCat = "T맵 목적지";
      else if (pathStr.includes('앱')) newCat = "App 설치 이력";
      else if (pathStr.includes('뉴스') || pathStr.includes('포털') || pathStr.includes('검색')) newCat = "네이트 관심사 (검색)";
      // Else keep original path (set above)
    }
    // 2. Lotte (L.Point)
    else if (seg.source === 'Lotte') {
      if (pathStr.includes('앱')) newCat = "App 설치이력";
      else if (pathStr.includes('구매이력')) newCat = "Lotte ON 쇼핑 관심사 (구매/조회/장바구니)";
      else if (cleanName.includes('카드') || pathStr.includes('결제')) newCat = "롯데카드 결제 내역";
      // Else keep original path
    }
    // 3. TG360
    else if (seg.source === 'TG360') {
      if (pathStr.includes('앱')) newCat = "APP 설치이력";
      // Else keep original path
    }
    // 4. WIFI
    else if (seg.source === 'WIFI') {
      // User requested: "원문 + 생성한 브랜드/업종 명을 활용".
      // For retrieved segments, we keep the original category (set above or existing).
    }
    // 5. KB (KB Kookmin Card)
    else if (seg.source === 'KB') {
      if (seg.cat === '결제이력' || pathStr.includes('결제')) newCat = "KB 국민카드 결제정보";
      else if (seg.cat === '금융성향' || pathStr.includes('금융')) newCat = "KB 금융/자산성향";
    }

    return { ...seg, cat: newCat, name: cleanName };
  });
}