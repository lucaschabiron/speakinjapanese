export type JLPTLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export type GrammarCategory = 
  | 'particles' 
  | 'verbs' 
  | 'adjectives' 
  | 'tense' 
  | 'conditionals' 
  | 'keigo' 
  | 'expressions' 
  | 'sentence_patterns';

export interface GrammarPoint {
  id: string;
  name: string;
  jlptLevel: JLPTLevel;
  category: GrammarCategory;
  description: string;
  examples: string[];
}

export const grammarPoints: GrammarPoint[] = [
  // N5 Level - Beginner
  {
    id: 'particle_wa',
    name: 'は (wa) particle',
    jlptLevel: 'N5',
    category: 'particles',
    description: 'Topic marker particle',
    examples: ['私は学生です。', 'これは本です。']
  },
  {
    id: 'particle_ga',
    name: 'が (ga) particle',
    jlptLevel: 'N5',
    category: 'particles',
    description: 'Subject marker particle',
    examples: ['犬がいます。', '雨が降っています。']
  },
  {
    id: 'particle_wo',
    name: 'を (wo) particle',
    jlptLevel: 'N5',
    category: 'particles',
    description: 'Direct object marker',
    examples: ['本を読みます。', 'コーヒーを飲みます。']
  },
  {
    id: 'particle_ni',
    name: 'に (ni) particle',
    jlptLevel: 'N5',
    category: 'particles',
    description: 'Direction, time, purpose marker',
    examples: ['学校に行きます。', '7時に起きます。']
  },
  {
    id: 'particle_de',
    name: 'で (de) particle',
    jlptLevel: 'N5',
    category: 'particles',
    description: 'Location of action, means/method marker',
    examples: ['図書館で勉強します。', '電車で行きます。']
  },
  {
    id: 'desu_dearu',
    name: 'です/である',
    jlptLevel: 'N5',
    category: 'verbs',
    description: 'Copula (to be)',
    examples: ['学生です。', '静かです。']
  },
  {
    id: 'present_tense',
    name: 'Present tense',
    jlptLevel: 'N5',
    category: 'tense',
    description: 'Present/future tense verbs',
    examples: ['食べます。', '行きます。']
  },
  {
    id: 'past_tense',
    name: 'Past tense',
    jlptLevel: 'N5',
    category: 'tense',
    description: 'Past tense verbs',
    examples: ['食べました。', '行きました。']
  },
  {
    id: 'negative_present',
    name: 'Negative present',
    jlptLevel: 'N5',
    category: 'tense',
    description: 'Present negative form',
    examples: ['食べません。', '行きません。']
  },
  {
    id: 'negative_past',
    name: 'Negative past',
    jlptLevel: 'N5',
    category: 'tense',
    description: 'Past negative form',
    examples: ['食べませんでした。', '行きませんでした。']
  },
  {
    id: 'i_adjectives',
    name: 'い-adjectives',
    jlptLevel: 'N5',
    category: 'adjectives',
    description: 'i-adjective conjugation',
    examples: ['大きい', '大きくない', '大きかった']
  },
  {
    id: 'na_adjectives',
    name: 'な-adjectives',
    jlptLevel: 'N5',
    category: 'adjectives',
    description: 'na-adjective conjugation',
    examples: ['きれいです', 'きれいではありません', 'きれいでした']
  },

  // N4 Level
  {
    id: 'te_form',
    name: 'て-form',
    jlptLevel: 'N4',
    category: 'verbs',
    description: 'Te-form for various uses',
    examples: ['食べて', '行って', '読んで']
  },
  {
    id: 'te_iru',
    name: 'ている',
    jlptLevel: 'N4',
    category: 'verbs',
    description: 'Progressive/state form',
    examples: ['食べています。', '住んでいます。']
  },
  {
    id: 'te_kudasai',
    name: 'てください',
    jlptLevel: 'N4',
    category: 'verbs',
    description: 'Polite request',
    examples: ['来てください。', '手伝ってください。']
  },
  {
    id: 'potential_form',
    name: 'Potential form',
    jlptLevel: 'N4',
    category: 'verbs',
    description: 'Can/able to do',
    examples: ['食べられます。', '泳げます。']
  },
  {
    id: 'conditional_tara',
    name: 'たら conditional',
    jlptLevel: 'N4',
    category: 'conditionals',
    description: 'If/when condition',
    examples: ['雨が降ったら', '時間があったら']
  },
  {
    id: 'conditional_ba',
    name: 'ば conditional',
    jlptLevel: 'N4',
    category: 'conditionals',
    description: 'If condition (hypothetical)',
    examples: ['安ければ', '来れば']
  },
  {
    id: 'volitional',
    name: 'Volitional form',
    jlptLevel: 'N4',
    category: 'verbs',
    description: 'Intention/suggestion',
    examples: ['食べよう', '行こう']
  },
  {
    id: 'particle_kara_made',
    name: 'から/まで particles',
    jlptLevel: 'N4',
    category: 'particles',
    description: 'From/until, because',
    examples: ['9時から5時まで', '雨だから']
  },

  // N3 Level
  {
    id: 'passive_form',
    name: 'Passive form',
    jlptLevel: 'N3',
    category: 'verbs',
    description: 'Passive voice',
    examples: ['食べられる', '作られる']
  },
  {
    id: 'causative_form',
    name: 'Causative form',
    jlptLevel: 'N3',
    category: 'verbs',
    description: 'Make/let someone do',
    examples: ['食べさせる', '行かせる']
  },
  {
    id: 'causative_passive',
    name: 'Causative passive',
    jlptLevel: 'N3',
    category: 'verbs',
    description: 'Be made to do',
    examples: ['食べさせられる', '待たされる']
  },
  {
    id: 'noni',
    name: 'のに',
    jlptLevel: 'N3',
    category: 'expressions',
    description: 'Despite/although',
    examples: ['雨なのに出かけた', '勉強したのに']
  },
  {
    id: 'tame_ni',
    name: 'ために',
    jlptLevel: 'N3',
    category: 'expressions',
    description: 'For the purpose of/because of',
    examples: ['健康のために', '試験のために']
  },
  {
    id: 'bakari',
    name: 'ばかり',
    jlptLevel: 'N3',
    category: 'expressions',
    description: 'Only/just',
    examples: ['遊んでばかり', '文句ばかり']
  },
  {
    id: 'honorific_basic',
    name: 'Basic honorific',
    jlptLevel: 'N3',
    category: 'keigo',
    description: 'お/ご + noun/verb',
    examples: ['お名前', 'ご質問', 'お待ちください']
  },

  // N2 Level
  {
    id: 'humble_keigo',
    name: 'Humble keigo',
    jlptLevel: 'N2',
    category: 'keigo',
    description: 'Humble forms',
    examples: ['いたします', '申します', '拝見します']
  },
  {
    id: 'respectful_keigo',
    name: 'Respectful keigo',
    jlptLevel: 'N2',
    category: 'keigo',
    description: 'Respectful forms',
    examples: ['いらっしゃいます', 'おっしゃいます', 'ご覧になります']
  },
  {
    id: 'tokoro',
    name: 'ところ expressions',
    jlptLevel: 'N2',
    category: 'sentence_patterns',
    description: 'Point in time/situation',
    examples: ['食べるところ', '食べたところ', '食べているところ']
  },
  {
    id: 'mono_expressions',
    name: 'もの expressions',
    jlptLevel: 'N2',
    category: 'sentence_patterns',
    description: 'After a verb in the た form, ものだ recalls a past habit. After an い-adjective, it can emphasize a feeling.',
    examples: ['昔はよくこの道を歩いたものだ。時がたつのは早いものだ。', '友達はありがたいものだ。']
  },
  {
    id: 'wake',
    name: 'わけ expressions',
    jlptLevel: 'N2',
    category: 'sentence_patterns',
    description: 'Reasoning/explanation',
    examples: ['忙しいわけ', 'そういうわけで']
  },

  // N1 Level
  {
    id: 'literary_forms',
    name: 'Literary forms',
    jlptLevel: 'N1',
    category: 'sentence_patterns',
    description: 'Classical/formal expressions',
    examples: ['であろう', 'たるもの', 'いかんによらず']
  },
  {
    id: 'advanced_conditionals',
    name: 'Advanced conditionals',
    jlptLevel: 'N1',
    category: 'conditionals',
    description: 'Complex conditional patterns',
    examples: ['ともなれば', 'ともなると', 'といったところで']
  },
  {
    id: 'business_keigo',
    name: 'Business keigo',
    jlptLevel: 'N1',
    category: 'keigo',
    description: 'Advanced business honorifics',
    examples: ['お忙しい中', 'ご足労', 'ご査収']
  }
];

export const getGrammarPointsByLevel = (level: JLPTLevel): GrammarPoint[] => {
  return grammarPoints.filter(point => point.jlptLevel === level);
};

export const getGrammarPointsByCategory = (category: GrammarCategory): GrammarPoint[] => {
  return grammarPoints.filter(point => point.category === category);
};

export const getGrammarPointById = (id: string): GrammarPoint | undefined => {
  return grammarPoints.find(point => point.id === id);
};
