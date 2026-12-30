export interface PracticeSentence {
  id: string;
  japanese: string;
  english: string[];
  grammarPointsUsed: string[];
  grammarNotes?: Record<string, { construction: string; explanation: string }>;
  difficulty: number;
  topic: string;
  hints?: string[];
}

export const practiceCorpus: PracticeSentence[] = [
  {
    id: "n5-1",
    japanese: "私は毎朝コーヒーを飲みます。",
    english: ["I drink coffee every morning.", "Every morning I drink coffee."],
    grammarPointsUsed: ["particle_wa", "particle_wo", "present_tense"],
    difficulty: 2,
    topic: "daily life",
    hints: ["Watch the object particle を.", "This is a present tense habit."],
  },
  {
    id: "n5-2",
    japanese: "今日は図書館で日本語を勉強します。",
    english: [
      "Today I will study Japanese at the library.",
      "I am studying Japanese at the library today.",
    ],
    grammarPointsUsed: ["particle_de", "particle_wo", "present_tense"],
    difficulty: 3,
    topic: "school",
    hints: ["で marks the place of the action.", "今日は means today."],
  },
  {
    id: "n5-3",
    japanese: "昨日は雨が降りました。",
    english: ["It rained yesterday.", "Yesterday it rained."],
    grammarPointsUsed: ["particle_wa", "particle_ga", "past_tense"],
    difficulty: 2,
    topic: "weather",
  },
  {
    id: "n5-4",
    japanese: "駅に八時に行きます。",
    english: ["I will go to the station at eight.", "I go to the station at eight."],
    grammarPointsUsed: ["particle_ni", "present_tense"],
    difficulty: 2,
    topic: "travel",
  },
  {
    id: "n5-5",
    japanese: "この部屋はとても静かです。",
    english: ["This room is very quiet.", "This room is really quiet."],
    grammarPointsUsed: ["particle_wa", "desu_dearu", "na_adjectives"],
    difficulty: 2,
    topic: "daily life",
  },
  {
    id: "n5-6",
    japanese: "その映画はあまりおもしろくなかったです。",
    english: [
      "That movie was not very interesting.",
      "That film was not very interesting.",
    ],
    grammarPointsUsed: ["particle_wa", "i_adjectives"],
    difficulty: 3,
    topic: "hobbies",
  },
  {
    id: "n4-1",
    japanese: "ご飯を食べてから、散歩します。",
    english: [
      "After I eat, I will take a walk.",
      "I will go for a walk after eating.",
    ],
    grammarPointsUsed: ["te_form", "present_tense"],
    difficulty: 4,
    topic: "daily life",
    hints: ["から here means after.", "The first verb is in て-form."],
  },
  {
    id: "n4-2",
    japanese: "今、友だちを駅で待っています。",
    english: [
      "I am waiting for my friend at the station now.",
      "I'm waiting for a friend at the station right now.",
    ],
    grammarPointsUsed: ["te_iru", "particle_wo", "particle_de"],
    difficulty: 4,
    topic: "travel",
  },
  {
    id: "n4-3",
    japanese: "時間があったら、その店に行きたいです。",
    english: [
      "If I have time, I want to go to that shop.",
      "If I have time, I'd like to go to that store.",
    ],
    grammarPointsUsed: ["conditional_tara", "particle_ni"],
    difficulty: 4,
    topic: "shopping",
  },
  {
    id: "n4-4",
    japanese: "この漢字が読めますか。",
    english: ["Can you read this kanji?"],
    grammarPointsUsed: ["potential_form", "particle_ga"],
    difficulty: 3,
    topic: "school",
  },
  {
    id: "n4-5",
    japanese: "暑ければ、窓を開けてください。",
    english: ["If it's hot, please open the window."],
    grammarPointsUsed: ["conditional_ba", "te_kudasai", "particle_wo"],
    difficulty: 4,
    topic: "daily life",
  },
  {
    id: "n4-6",
    japanese: "週末は海まで車で行こう。",
    english: ["Let's drive to the beach this weekend.", "Let's go to the sea by car this weekend."],
    grammarPointsUsed: ["volitional", "particle_kara_made", "particle_de"],
    difficulty: 4,
    topic: "travel",
  },
  {
    id: "n3-1",
    japanese: "宿題をしないで遊んでばかりいる。",
    english: [
      "He does nothing but play without doing his homework.",
      "They just keep playing instead of doing homework.",
    ],
    grammarPointsUsed: ["bakari", "te_iru"],
    difficulty: 5,
    topic: "school",
  },
  {
    id: "n3-2",
    japanese: "雨なのに、彼は傘を持たずに出かけた。",
    english: [
      "Even though it was raining, he went out without taking an umbrella.",
      "Although it was raining, he left without an umbrella.",
    ],
    grammarPointsUsed: ["noni", "particle_wo"],
    difficulty: 5,
    topic: "weather",
  },
  {
    id: "n3-3",
    japanese: "健康のために、毎日三十分歩いています。",
    english: [
      "For my health, I walk for thirty minutes every day.",
      "I walk for thirty minutes every day for my health.",
    ],
    grammarPointsUsed: ["tame_ni", "te_iru"],
    difficulty: 5,
    topic: "health",
  },
  {
    id: "n3-4",
    japanese: "先生にその質問を聞かれました。",
    english: ["I was asked that question by the teacher."],
    grammarPointsUsed: ["passive_form", "particle_wo"],
    grammarNotes: {
      passive_form: {
        construction: "聞く → 聞かれる → 聞かれました",
        explanation:
          "聞かれました is the polite past of the passive. In 先生に, に marks who acts. The teacher asks the question. The speaker is asked, even though “I” is left out.",
      },
    },
    difficulty: 5,
    topic: "school",
  },
  {
    id: "n3-5",
    japanese: "母は私に野菜を食べさせようとします。",
    english: ["My mother tries to make me eat vegetables."],
    grammarPointsUsed: ["causative_form", "volitional", "particle_wo"],
    grammarNotes: {
      causative_form: {
        construction: "食べる → 食べさせる → 食べさせようとします",
        explanation:
          "The mother tries to make the speaker eat vegetables. 母は tells us who is trying. In 私に, に marks the speaker as the person expected to eat.",
      },
      volitional: {
        construction: "食べさせよう + とします",
        explanation:
          "The volitional form followed by とします means “tries to.” We don’t know whether the speaker actually eats the vegetables.",
      },
    },
    difficulty: 6,
    topic: "food",
  },
  {
    id: "n3-6",
    japanese: "放課後、教室を掃除させられました。",
    english: [
      "I was made to clean the classroom after school.",
      "I was forced to clean the classroom after school.",
    ],
    grammarPointsUsed: ["causative_passive"],
    grammarNotes: {
      causative_passive: {
        construction: "掃除する → 掃除させる → 掃除させられる → 掃除させられました",
        explanation:
          "The speaker was forced to clean the classroom. The causative passive tells us that the implied “I” had no choice. The sentence does not say who gave the order.",
      },
    },
    difficulty: 6,
    topic: "school",
    hints: ["The speaker had no choice about doing the cleaning."],
  },
  {
    id: "n3-7",
    japanese: "こちらで少々お待ちください。",
    english: [
      "Please wait here for a moment.",
      "Please wait here a little while.",
    ],
    grammarPointsUsed: ["honorific_basic"],
    difficulty: 5,
    topic: "customer service",
    hints: ["For a respectful request, use お + verb stem + ください."],
  },
  {
    id: "n2-1",
    japanese: "会議が始まるところですから、携帯電話を切ってください。",
    english: [
      "The meeting is just about to start, so please turn off your phone.",
      "The meeting is about to begin, so please switch off your cell phone.",
    ],
    grammarPointsUsed: ["tokoro", "te_kudasai", "particle_wo"],
    difficulty: 6,
    topic: "work",
  },
  {
    id: "n2-2",
    japanese: "その説明が本当だというわけではありません。",
    english: [
      "That does not necessarily mean the explanation is true.",
      "It does not mean that explanation is true.",
    ],
    grammarPointsUsed: ["wake"],
    difficulty: 6,
    topic: "work",
  },
  {
    id: "n2-3",
    japanese: "後で資料を拝見します。",
    english: ["I will look over the materials later.", "I will review the documents later."],
    grammarPointsUsed: ["humble_keigo", "present_tense"],
    difficulty: 6,
    topic: "work",
  },
  {
    id: "n2-4",
    japanese: "部長はもうご覧になりましたか。",
    english: ["Has the department manager already seen it?"],
    grammarPointsUsed: ["respectful_keigo", "past_tense"],
    difficulty: 6,
    topic: "work",
  },
  {
    id: "n1-1",
    japanese: "結果いかんによらず、最後まで責任を持って対応します。",
    english: [
      "Regardless of the outcome, I will handle it responsibly to the end.",
      "No matter the result, I will see it through responsibly.",
    ],
    grammarPointsUsed: ["literary_forms"],
    difficulty: 8,
    topic: "work",
  },
  {
    id: "n1-2",
    japanese: "ともなれば、準備に数か月かかるのも当然だ。",
    english: [
      "In that case, it is only natural that preparation takes several months.",
      "If it comes to that, it is natural for preparation to take several months.",
    ],
    grammarPointsUsed: ["advanced_conditionals", "desu_dearu"],
    difficulty: 8,
    topic: "work",
  },
  {
    id: "n1-3",
    japanese: "本日はお忙しい中、弊社までご足労いただき、誠にありがとうございます。",
    english: [
      "Thank you very much for taking time out of your busy schedule to visit our office today.",
      "We sincerely appreciate you coming to our office today despite your busy schedule.",
    ],
    grammarPointsUsed: ["business_keigo"],
    difficulty: 8,
    topic: "work",
  },
  {
    id: "en-1",
    japanese: "明日は早く起きなければなりません。",
    english: ["I have to wake up early tomorrow.", "I must get up early tomorrow."],
    grammarPointsUsed: ["present_tense"],
    difficulty: 3,
    topic: "daily life",
  },
  {
    id: "en-2",
    japanese: "日本に行ったら、おいしいラーメンを食べたいです。",
    english: [
      "If I go to Japan, I want to eat delicious ramen.",
      "When I go to Japan, I want to eat good ramen.",
    ],
    grammarPointsUsed: ["conditional_tara", "particle_ni", "particle_wo"],
    difficulty: 4,
    topic: "travel",
  },
];
