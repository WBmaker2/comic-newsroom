export interface PromptPerspective {
  id: 'observer' | 'insider' | 'challenger' | 'future' | 'reporter' | 'object';
  label: string;
  tagline: string;
  question: string;
  helpers: [string, string];
}

/** 만화로 다시 말할 때 관점을 고르는 이야기 프롬프트 카드 6장. */
export const PROMPT_PERSPECTIVES: PromptPerspective[] = [
  {
    id: 'observer',
    label: '관찰자',
    tagline: '처음 이 소식을 들은 사람의 눈',
    question: '이 소식을 처음 들은 학생의 눈으로 그리면 어떤 장면이 먼저 보일까요?',
    helpers: ['주인공은 어디에 서 있나요?', '표정과 몸짓으로 어떤 감정을 보여 줄까요?'],
  },
  {
    id: 'insider',
    label: '당사자',
    tagline: '소식을 직접 겪은 사람의 목소리',
    question: '소식을 직접 겪은 사람이라면 무엇을 가장 먼저 말하고 싶을까요?',
    helpers: ['그 사람이 겪은 일을 한 문장으로 적어 보세요.', '말풍선에 어떤 속마음을 담을까요?'],
  },
  {
    id: 'challenger',
    label: '반대 입장',
    tagline: '다르게 생각하는 사람의 이유',
    question: '이 소식에 반대하거나 걱정하는 사람은 무엇이라고 말할까요?',
    helpers: ['반대 의견에도 근거가 있나요?', '두 입장을 모두 공평하게 그렸나요?'],
  },
  {
    id: 'future',
    label: '미래의 시선',
    tagline: '1년 뒤에서 돌아보는 장면',
    question: '1년 뒤 이 소식을 돌아본다면 무엇이 달라져 있을까요?',
    helpers: ['그때 가장 달라진 것은 무엇인가요?', '미래의 인물은 어떤 표정을 짓고 있나요?'],
  },
  {
    id: 'reporter',
    label: '기록자',
    tagline: '꼭 남겨야 할 사실을 챙기는 기자',
    question: '기자가 만화에 꼭 남겨야 할 사실은 무엇일까요?',
    helpers: ['누가, 언제, 어디서, 무엇을 했나요?', '만화에 넣지 않은 사실은 무엇인가요?'],
  },
  {
    id: 'object',
    label: '사물·동물의 시선',
    tagline: '운동장, 책상, 나무가 들려주는 이야기',
    question: '운동장이나 책상, 나무가 이 소식을 본다면 무슨 말을 할까요?',
    helpers: ['사물은 어디에 있고 무엇을 보고 있나요?', '사물의 입으로 말하면 어떤 재미가 생길까요?'],
  },
];

export const STORY_SAFETY_REMINDER =
  '상상해서 더해도 좋지만, 사실과 출처는 만화 아래에 그대로 남겨요. 실제 친구나 선생님의 이름은 쓰지 않아요.';
