export interface SavedSegment {
    id: string;
    timestamp: number;
    title: string; // 타겟명/기업명 등 대표 키워드
    data: {
      TARGET_GROUPS: any[];
      RAW_DATA: any;
    };
  }
  
  const STORAGE_KEY = 'dmp_segment_history';
  
  export const storage = {
    // 데이터 저장
    save: (title: string, data: any): string => {
      const history = storage.getAll();
      const newId = Date.now().toString();
      const newItem: SavedSegment = {
        id: newId,
        timestamp: Date.now(),
        title: title.length > 20 ? title.substring(0, 20) + '...' : title, // 제목 길이 제한
        data: data
      };
      
      // 최신순 저장
      const updatedHistory = [newItem, ...history];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedHistory));
      return newId;
    },
  
    // 전체 목록 불러오기
    getAll: (): SavedSegment[] => {
      const data = localStorage.getItem(STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    },
  
    // 특정 ID 데이터 불러오기
    getById: (id: string): SavedSegment | undefined => {
      const history = storage.getAll();
      return history.find(item => item.id === id);
    },
  
    // 삭제
    delete: (id: string) => {
      const history = storage.getAll();
      const filtered = history.filter(item => item.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
    }
  };