export interface HttpResponse {
    status: number;
    /** Parsed JSON body, or undefined when the body is empty or not JSON. */
    body: unknown;
    text: string;
    headers: Headers;
}
export interface CheckContext {
    baseUrl: string;
    /** The milestone being verified (cumulative runs execute earlier checks too). */
    target: number;
    request(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<HttpResponse>;
    /** Headers for event writes; from M4 on this carries an organizer token. */
    writeHeaders(): Promise<Record<string, string>>;
    /** A value unique to this run, for fixture titles. */
    unique(prefix: string): string;
    expectStatus(res: HttpResponse, status: number): void;
    /** Fails the check with an expected/actual pair unless `condition` holds. */
    assert(condition: boolean, expected: string, actual: unknown): void;
}
export interface Check {
    id: string;
    milestone: number;
    title: string;
    run(ctx: CheckContext): Promise<void>;
}
export interface CheckResult {
    id: string;
    milestone: number;
    title: string;
    status: 'passed' | 'failed';
    /** Last request the check made, e.g. `POST /events {"title":"x"}`. */
    request?: string;
    expected?: string;
    actual?: string;
}
export interface Report {
    target: number;
    baseUrl: string;
    passed: number;
    failed: number;
    results: CheckResult[];
}
