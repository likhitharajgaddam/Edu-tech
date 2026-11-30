export const JUDGE0_LANGUAGE_IDS: Record<string, number> = {
  C: 50,
  'C++': 54,
  Python: 71,
};

export class CompilerUnavailableError extends Error {
  details: string;
  configurationRequired: boolean;
  statusCode: number;

  constructor(message: string, details = '', configurationRequired = false, statusCode = 503) {
    super(message);
    this.details = details;
    this.configurationRequired = configurationRequired;
    this.statusCode = statusCode;
  }
}

export function isCompilerConfigured(): boolean {
  return Boolean((process.env.JUDGE0_API_URL || '').trim() && (process.env.JUDGE0_API_KEY || '').trim());
}

export interface SingleExecResult {
  stdout: string;
  stderr: string;
  status_description: string;
  time?: string;
  memory?: number;
}

export interface TestCaseSpec {
  input_data: string;
  expected_output: string;
  is_visible: number | boolean;
  order_index: number;
}

export interface CaseResult {
  order_index: number;
  is_visible: boolean;
  passed: boolean;
  status: string;
  input: string | null;
  expected_output: string | null;
  actual_output: string | null;
}

export interface EvalResult {
  status_description: string;
  passed_cases: number;
  total_cases: number;
  score_awarded: number;
  max_marks: number;
  stdout: string;
  stderr: string;
  time?: string;
  memory?: number;
  test_results: CaseResult[];
}

export type ExecuteSingleFn = (language: string, sourceCode: string, stdin?: string) => Promise<SingleExecResult>;

function encodeB64(val: string): string {
  return Buffer.from(val || '', 'utf-8').toString('base64');
}

function decodeB64(val?: string | null): string {
  if (!val) return '';
  try {
    return Buffer.from(val, 'base64').toString('utf-8');
  } catch {
    return String(val);
  }
}

function normalizeOut(text: string): string {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .trim()
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

function mapStatus(statusId?: number, rawDesc?: string): string {
  if (statusId === 1) return 'Queued';
  if (statusId === 2) return 'Processing';
  if (statusId === 3) return 'Accepted';
  if (statusId === 4) return 'Wrong Answer';
  if (statusId === 5) return 'Time Limit Exceeded';
  if (statusId === 6) return 'Compilation Error';
  if (statusId && statusId >= 7 && statusId <= 12) return 'Runtime Error';
  return rawDesc || 'Runtime Error';
}

export async function executeSingleJudge0(
  language: string,
  sourceCode: string,
  stdinInput = ''
): Promise<SingleExecResult> {
  if (!JUDGE0_LANGUAGE_IDS[language]) {
    throw new Error('Unsupported language. Choose Python, C, or C++.');
  }
  if (!sourceCode || !sourceCode.trim()) {
    throw new Error('Source code cannot be empty.');
  }

  const judge0Url = (process.env.JUDGE0_API_URL || '').trim().replace(/\/+$/, '');
  const judge0Key = (process.env.JUDGE0_API_KEY || '').trim();
  const judge0Host = (process.env.JUDGE0_API_HOST || '').trim();

  if (!judge0Url || !judge0Key) {
    throw new CompilerUnavailableError(
      'Online compiler service (Judge0 CE) is not configured.',
      'Set JUDGE0_API_URL and JUDGE0_API_KEY (plus JUDGE0_API_HOST when using RapidAPI) in your server .env file and restart the server. Fake execution outputs are disabled.',
      true,
      503
    );
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (judge0Host) {
    headers['X-RapidAPI-Host'] = judge0Host;
    headers['X-RapidAPI-Key'] = judge0Key;
  } else {
    headers['X-Auth-Token'] = judge0Key;
  }

  let resp: Response;
  try {
    resp = await fetch(`${judge0Url}/submissions?base64_encoded=true&wait=true`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        language_id: JUDGE0_LANGUAGE_IDS[language],
        source_code: encodeB64(sourceCode),
        stdin: encodeB64(stdinInput),
        cpu_time_limit: 2.0,
        memory_limit: 128000,
      }),
    });
  } catch (err) {
    throw new CompilerUnavailableError(
      'Unable to reach the Judge0 compiler API.',
      err instanceof Error ? err.message : 'Network error',
      false,
      502
    );
  }

  if (!resp.ok) {
    throw new CompilerUnavailableError(
      `Judge0 compiler returned HTTP ${resp.status}.`,
      'Verify your JUDGE0_API_URL, JUDGE0_API_KEY, and quota limits.',
      false,
      502
    );
  }

  const data = (await resp.json()) as {
    stdout?: string | null;
    stderr?: string | null;
    compile_output?: string | null;
    status?: { id?: number; description?: string };
    time?: string;
    memory?: number;
  };

  const mappedStatus = mapStatus(data.status?.id, data.status?.description);
  const stdout = decodeB64(data.stdout);
  const compileOut = decodeB64(data.compile_output);
  let stderr = decodeB64(data.stderr) || compileOut;
  if (data.status?.id === 6 && !stderr) {
    stderr = 'Compilation failed.';
  }

  return {
    stdout,
    stderr,
    status_description: mappedStatus,
    time: data.time,
    memory: data.memory,
  };
}

export async function evaluateAgainstTestCases(
  language: string,
  sourceCode: string,
  testCases: TestCaseSpec[],
  maxMarks = 10,
  runner: ExecuteSingleFn = executeSingleJudge0
): Promise<EvalResult> {
  if (!testCases.length) {
    throw new Error('Problem has no test cases configured.');
  }

  let passedCases = 0;
  let overallStatus = 'Accepted';
  let firstStdout = '';
  let firstStderr = '';
  let execTime: string | undefined;
  let memoryKb: number | undefined;
  const caseResults: CaseResult[] = [];

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    const res = await runner(language, sourceCode, tc.input_data);
    if (i === 0) {
      firstStdout = res.stdout;
      firstStderr = res.stderr;
      execTime = res.time;
      memoryKb = res.memory;
    }

    const vis = Boolean(tc.is_visible);
    if (res.status_description === 'Compilation Error') {
      overallStatus = 'Compilation Error';
      firstStderr = res.stderr;
      caseResults.push({
        order_index: tc.order_index,
        is_visible: vis,
        passed: false,
        status: 'Compilation Error',
        input: vis ? tc.input_data : null,
        expected_output: vis ? tc.expected_output : null,
        actual_output: null,
      });
      break;
    }

    let casePassed = false;
    if (['Time Limit Exceeded', 'Runtime Error', 'Queued', 'Processing'].includes(res.status_description)) {
      if (overallStatus === 'Accepted') overallStatus = res.status_description;
      if (res.stderr && !firstStderr) firstStderr = res.stderr;
    } else {
      casePassed = normalizeOut(res.stdout) === normalizeOut(tc.expected_output);
      if (!casePassed && overallStatus === 'Accepted') overallStatus = 'Wrong Answer';
    }

    if (casePassed) passedCases++;

    caseResults.push({
      order_index: tc.order_index,
      is_visible: vis,
      passed: casePassed,
      status: casePassed ? 'Accepted' : res.status_description !== 'Accepted' ? res.status_description : 'Wrong Answer',
      input: vis ? tc.input_data : null,
      expected_output: vis ? tc.expected_output : null,
      actual_output: vis ? res.stdout : null,
    });
  }

  let scoreAwarded = 0;
  if (overallStatus !== 'Compilation Error') {
    if (passedCases === testCases.length) {
      overallStatus = 'Accepted';
      scoreAwarded = maxMarks;
    } else {
      scoreAwarded = Math.round((passedCases / testCases.length) * maxMarks * 100) / 100;
    }
  }

  return {
    status_description: overallStatus,
    passed_cases: passedCases,
    total_cases: testCases.length,
    score_awarded: scoreAwarded,
    max_marks: maxMarks,
    stdout: firstStdout,
    stderr: firstStderr,
    time: execTime,
    memory: memoryKb,
    test_results: caseResults,
  };
}
