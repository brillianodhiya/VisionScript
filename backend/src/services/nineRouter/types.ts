export interface TrendTopic {
  id: string;
  title: string;
  source: string;
  description: string;
  score: number;
}

export interface StoryboardOutline {
  title: string;
  description: string;
  visualStyle: string;
  panels: {
    sequenceNumber: number;
    estimatedDurationSeconds: number;
    promptInstruction: string;
    narrationScript?: string;
  }[];
}

export interface SketchOutput {
  imageUrl: string;
}

export interface MultiPartStoryboardOutline {
  parts: {
    title: string;
    description: string;
    visualStyle: string;
    panels: {
      sequenceNumber: number;
      estimatedDurationSeconds: number;
      promptInstruction: string;
      narrationScript?: string;
    }[];
  }[];
}
