export type Pillar = 'Know' | 'Control' | 'Grow' | 'Protect' | 'Build';

export type WidgetType = 'compound' | 'split' | 'emergency' | 'networth' | 'cashflow';

export interface WidgetSpec {
  type: WidgetType;
  title: string;
  intro: string;
  defaults?: Record<string, number>;
}

export interface Section { heading: string; paragraphs: string[] }
export interface QuizQuestion { question: string; options: string[]; correct: number; explanation: string }
export interface ApplyLink { to: string; label: string }

export interface LearningModule {
  id: string;
  order: number;
  title: string;
  pillar: Pillar;
  minutes: number;
  summary: string;
  sections: Section[];
  widget: WidgetSpec;
  quiz: QuizQuestion[];
  apply: ApplyLink[];
}

export interface GlossaryTerm { term: string; definition: string }
