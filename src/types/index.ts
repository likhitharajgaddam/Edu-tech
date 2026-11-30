export type TrackSlug = 'python' | 'c' | 'cpp' | 'dsa';
export type CodeLanguage = 'Python' | 'C' | 'C++';
export type ExamType = 'TOPIC_EXAM' | 'PRACTICE_TEST' | 'GRAND_TEST' | 'FINAL_EXAM';

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  selected_tracks: string[];
  streak_days?: number;
  created_at: string;
}

export interface TrackSummary {
  id: number;
  slug: TrackSlug;
  title: string;
  description?: string;
  default_language?: CodeLanguage;
  supported_languages?: CodeLanguage[];
  total_topics: number;
  completed_topics: number;
  unlocked_topics: number;
  grand_tests_passed: number;
  grand_tests_total: number;
  final_exam_unlocked: boolean;
  final_exam_passed: boolean;
}

export interface DashboardPayload {
  profile: UserProfile;
  stats: {
    total_topics: number;
    topics_completed: number;
    topics_locked: number;
    coding_attempted: number;
    coding_solved: number;
    mcqs_attempted: number;
    average_mcq_score: number;
    exams_attempted: number;
    exam_pass_count: number;
    exam_fail_count: number;
    highest_exam_score: number;
    overall_percentage: number;
    streak_days: number;
  };
  track_summaries: TrackSummary[];
  weak_topics: Array<{ topic_id: number; topic_title: string; track_title: string; average_percentage: number }>;
  strong_topics: Array<{ topic_id: number; topic_title: string; track_title: string; average_percentage: number }>;
  missed_concepts: Array<{ concept: string; misses: number }>;
  recent_results: ExamHistoryItem[];
  upcoming_topic: {
    topic_id: number;
    title: string;
    slug: string;
    track_slug: TrackSlug;
    track_title: string;
    order_index: number;
  } | null;
  recommendations: Array<{
    id: number;
    tier: 'REVISION' | 'ADDITIONAL_PRACTICE' | 'MEDIUM_CHALLENGE' | 'ADVANCED_NEXT';
    title: string;
    reason: string;
    action_url: string;
  }>;
  score_progression?: Array<{
    id: number;
    label: string;
    percentage: number;
    submitted_at: string;
  }>;
}

export interface SyllabusTopicItem {
  id: number;
  slug: string;
  order_index: number;
  unit_name: string;
  title: string;
  summary: string;
  lesson_completed: boolean;
  is_unlocked: boolean;
  exam_passed: boolean;
  best_score: number;
  topic_exam_id: number | null;
  practice_test_id: number | null;
}

export interface GrandTestItem {
  exam_definition_id: number;
  group_number: number;
  title: string;
  topic_start_order: number;
  topic_end_order: number;
  is_unlocked: boolean;
  passed: boolean;
  best_score: number;
  total_marks: number;
  passing_marks: number;
}

export interface FinalExamItem {
  exam_definition_id: number;
  title: string;
  is_unlocked: boolean;
  passed: boolean;
  best_score: number;
  certificate_code: string | null;
  total_marks: number;
  passing_marks: number;
}

export interface TrackSyllabusPayload {
  track: {
    id: number;
    slug: TrackSlug;
    title: string;
    description: string;
    default_language: CodeLanguage;
    supported_languages: CodeLanguage[];
  };
  topics: SyllabusTopicItem[];
  grand_tests: GrandTestItem[];
  final_exam: FinalExamItem | null;
}

export interface TopicDetailPayload {
  track: {
    id: number;
    slug: TrackSlug;
    title: string;
    default_language: CodeLanguage;
    supported_languages: CodeLanguage[];
  };
  topic: {
    id: number;
    slug: string;
    order_index: number;
    unit_name: string;
    title: string;
    summary: string;
    lesson_completed: boolean;
    exam_passed: boolean;
    best_score: number;
    topic_exam_id: number | null;
    practice_test_id: number | null;
  };
  lesson: {
    detailed_explanation: string;
    learning_objectives: string[];
    syntax_concepts: string[];
    code_examples: Array<{
      title: string;
      language: string;
      code: string;
      code_explanation: string;
    }>;
    real_world_examples: string[];
    common_mistakes: string[];
    important_notes: string[];
  };
  subtopics: Array<{ id: number; order_index: number; title: string; content: string }>;
  coding_problems: Array<{ id: number; title: string; difficulty: string; solved: boolean }>;
  navigation: {
    prev_slug: string | null;
    next_slug: string | null;
    next_unlocked: boolean;
  };
}

export interface CodingProblemListItem {
  id: number;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  topic_id: number;
  topic_title: string;
  track_slug: TrackSlug;
  track_title: string;
  supported_languages: CodeLanguage[];
  marks: number;
  solved: boolean;
}

export interface CodingProblemDetail {
  id: number;
  title: string;
  problem_statement: string;
  difficulty: 'easy' | 'medium' | 'hard';
  input_format: string;
  output_format: string;
  constraints_text: string;
  sample_input: string;
  sample_output: string;
  explanation: string;
  requirements: string;
  starter_code: Record<string, string>;
  marks: number;
  track_slug: TrackSlug;
  track_title: string;
  supported_languages: CodeLanguage[];
  topic_title: string;
  visible_test_cases: Array<{ input_data: string; expected_output: string }>;
}

export interface CompilerRunResult {
  stdout: string;
  stderr: string;
  status_description: string;
  time?: string;
  memory?: number;
}

export interface CodingSubmissionResult {
  submission_id: number;
  status_description: string;
  passed_cases: number;
  total_cases: number;
  score_awarded: number;
  max_marks: number;
  stdout: string;
  stderr: string;
  time?: string;
  memory?: number;
  test_results: Array<{
    order_index: number;
    is_visible: boolean;
    passed: boolean;
    status: string;
    input: string | null;
    expected_output: string | null;
    actual_output: string | null;
  }>;
}

export interface ExamSessionPayload {
  session_id: number;
  exam_definition_id: number;
  title: string;
  exam_type: ExamType;
  track_slug: TrackSlug;
  track_title: string;
  supported_languages: CodeLanguage[];
  preferred_language: CodeLanguage;
  status: string;
  attempt_number: number;
  total_marks: number;
  passing_marks: number;
  duration_minutes: number;
  remaining_seconds: number;
  mcqs: Array<{
    order_index: number;
    question_id: number;
    difficulty: string;
    question_text: string;
    options: { A: string; B: string; C: string; D: string };
    marks: number;
    selected_option: string | null;
    marked_for_review: boolean;
  }>;
  coding_problems: Array<{
    order_index: number;
    problem_id: number;
    title: string;
    problem_statement: string;
    difficulty: string;
    input_format: string;
    output_format: string;
    constraints_text: string;
    sample_input: string;
    sample_output: string;
    explanation: string;
    requirements: string;
    starter_code: Record<string, string>;
    visible_test_cases: Array<{ input_data: string; expected_output: string }>;
    marks: number;
    code_submitted: string | null;
    language_used: CodeLanguage;
    marked_for_review: boolean;
  }>;
}

export interface ExamHistoryItem {
  id: number;
  exam_name: string;
  track_title: string;
  track_slug?: string;
  topic_or_group?: string;
  exam_type: ExamType;
  attempt_number: number;
  mcq_marks?: number;
  mcq_total?: number;
  coding_marks?: number;
  coding_total?: number;
  total_marks: number;
  max_marks: number;
  percentage: number;
  passed: boolean;
  submitted_at: string;
}

export interface ExamResultDetailPayload {
  id: number;
  exam_definition_id: number;
  exam_name: string;
  track_slug: TrackSlug;
  track_title: string;
  topic_id: number | null;
  group_number: number | null;
  exam_type: ExamType;
  attempt_number: number;
  mcq_marks: number;
  mcq_total: number;
  coding_marks: number;
  coding_total: number;
  total_marks: number;
  max_marks: number;
  passing_marks: number;
  percentage: number;
  passed: boolean;
  submitted_at: string;
  certificate_code: string | null;
  student_name: string;
  unlocked: string[];
  mcq_review: Array<{
    question_id: number;
    topic_id: number;
    concept_tag: string;
    question_text: string;
    options: { A: string; B: string; C: string; D: string };
    selected_option: string | null;
    correct_option: string;
    is_correct: boolean;
    explanation: string;
    marks_awarded: number;
    max_marks: number;
  }>;
  coding_review: Array<{
    problem_id: number;
    title: string;
    difficulty: string;
    language: string;
    code_submitted: string;
    status_description: string;
    passed_cases: number;
    total_cases: number;
    score_awarded: number;
    max_marks: number;
    test_results: CodingSubmissionResult['test_results'];
  }>;
}

export interface CodingSubmissionHistoryItem {
  id: number;
  problem_id: number;
  problem_title: string;
  language: CodeLanguage;
  status_description: string;
  passed_cases: number;
  total_cases: number;
  score_awarded: number;
  max_marks: number;
  created_at: string;
}

export interface McqPracticePayload {
  topic: { id: number; title: string };
  questions: Array<{
    id: number;
    difficulty: 'easy' | 'medium' | 'hard';
    question_text: string;
    options: { A: string; B: string; C: string; D: string };
    correct_option: 'A' | 'B' | 'C' | 'D';
    explanation: string;
  }>;
}
