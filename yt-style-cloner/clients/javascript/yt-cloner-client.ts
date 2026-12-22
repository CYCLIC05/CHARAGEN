/**
 * yt-cloner-client.ts — typed client for the YouTube Style Cloner
 * local integration API (see ../../INTEGRATION.md and ../../openapi.json).
 *
 * No dependencies. Works anywhere `fetch` exists: Electron renderer or
 * main, Tauri (webview fetch), plain web, Node 18+.
 *
 * The sidecar is local-first: your app spawns `python main.py serve`
 * and calls it on localhost. Muse the personal agent has no embeddable
 * API — vision/image generation comes from your own model access.
 */

export interface YtClonerOptions {
  /** Default http://127.0.0.1:8765 */
  baseUrl?: string;
  /** Bearer token, only if the sidecar was started with YT_CLONER_API_TOKEN set. Read it from your app's env/secure storage — never hard-code it. */
  token?: string;
  /** Injectable fetch (tests, Tauri http plugin, proxies). */
  fetchFn?: typeof fetch;
}

export interface Job {
  id: string;
  kind: string;
  status: "running" | "done" | "error";
  stage: string;
  workspace_id: string | null;
  video_id: string | null;
  log: string[];
  result: Record<string, unknown> | null;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobCreated {
  job_id: string;
  id: string;
  status: "running";
  workspace_id?: string;
  video_id?: string;
  poll: string;
}

export interface WorkspaceDetail {
  video_id: string;
  ingest: Record<string, unknown> | null;
  spec: Record<string, unknown> | null;
  manifest: Record<string, unknown> | null;
  verification: Record<string, unknown> | null;
  keyframes: string[];
  crops: string[];
  sheets: string[];
  panels: string[];
  prompts: Record<string, string>;
  agent_task: string | null;
  report: string | null;
  [key: string]: unknown;
}

export type VerifyStatus = "pass" | "fail" | "pending";
export type VerifyScores = Partial<
  Record<
    | "source_comparison"
    | "face_features"
    | "proportions"
    | "outfit"
    | "palette"
    | "line_shading"
    | "medium",
    number
  >
>;

export class YtClonerError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "YtClonerError";
  }
}

export class YtClonerClient {
  private baseUrl: string;
  private token?: string;
  private fetchFn: typeof fetch;

  constructor(options: YtClonerOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "http://127.0.0.1:8765").replace(/\/$/, "");
    this.token = options.token;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    rawBody?: BodyInit,
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (this.token) headers["Authorization"] = `Bearer ${this.token}`;
    let payload: BodyInit | undefined = rawBody;
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await this.fetchFn(`${this.baseUrl}/api/v1${path}`, {
      method,
      headers,
      body: payload,
    });
    if (!res.ok) {
      let code = "http_error";
      let message = `HTTP ${res.status}`;
      try {
        const data: any = await res.json();
        if (data?.error?.code) {
          code = data.error.code;
          message = data.error.message ?? message;
        } else if (typeof data?.error === "string") {
          message = data.error;
        }
      } catch {
        /* non-JSON error body */
      }
      throw new YtClonerError(res.status, code, message);
    }
    return (await res.json()) as T;
  }

  health(): Promise<Record<string, unknown>> {
    return this.request("GET", "/health");
  }

  resolveYoutube(input: string, count = 1, tab?: string) {
    return this.request<Record<string, unknown>>("POST", "/youtube/resolve", {
      input,
      count,
      tab,
    });
  }

  /** Create a job from a YouTube URL, channel @handle, or channel name. */
  createJobFromYoutube(
    input: string,
    options: { count?: number; tab?: "videos" | "shorts" | "streams" } = {},
  ): Promise<JobCreated> {
    return this.request("POST", "/jobs", { input, ...options });
  }

  /** Create a job from an uploaded video/image (File, Blob, ArrayBuffer…). */
  createJobFromUpload(name: string, data: BodyInit): Promise<JobCreated> {
    return this.request(
      "POST",
      `/jobs/upload?name=${encodeURIComponent(name)}`,
      undefined,
      data,
    );
  }

  getJob(jobId: string): Promise<Job> {
    return this.request("GET", `/jobs/${encodeURIComponent(jobId)}`);
  }

  /** Poll until the job finishes; onLog receives new progress lines. */
  async waitForJob(
    jobId: string,
    options: {
      intervalMs?: number;
      timeoutMs?: number;
      onLog?: (lines: string[], job: Job) => void;
    } = {},
  ): Promise<Job> {
    const intervalMs = options.intervalMs ?? 1000;
    const deadline = Date.now() + (options.timeoutMs ?? 30 * 60 * 1000);
    let seen = 0;
    for (;;) {
      const job = await this.getJob(jobId);
      if (options.onLog && job.log.length > seen) {
        options.onLog(job.log.slice(seen), job);
        seen = job.log.length;
      }
      if (job.status === "done") return job;
      if (job.status === "error") {
        throw new YtClonerError(500, "job_failed", job.error ?? "Job failed");
      }
      if (Date.now() > deadline) {
        throw new YtClonerError(408, "job_timeout", `Job ${jobId} timed out`);
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }

  listWorkspaces() {
    return this.request<{ workspaces: Record<string, unknown>[] }>(
      "GET",
      "/workspaces",
    );
  }

  getWorkspace(workspaceId: string): Promise<WorkspaceDetail> {
    return this.request("GET", `/workspaces/${encodeURIComponent(workspaceId)}`);
  }

  getSpec(workspaceId: string) {
    return this.request<{ spec: Record<string, unknown> }>(
      "GET",
      `/workspaces/${encodeURIComponent(workspaceId)}/spec`,
    );
  }

  /** Save + validate the spec; prompts and the sheet manifest re-render. */
  saveSpec(workspaceId: string, spec: Record<string, unknown>) {
    return this.request("POST", `/workspaces/${encodeURIComponent(workspaceId)}/spec`, {
      spec,
    });
  }

  analyze(
    workspaceId: string,
    provider: "manual" | "validate" | "gemini" | "openai" = "manual",
    force = false,
  ) {
    return this.request(
      "POST",
      `/workspaces/${encodeURIComponent(workspaceId)}/analyze`,
      { provider, force },
    );
  }

  /** Render prompts + stitch supplied panels. provider: none|openai|comfyui. */
  generate(
    workspaceId: string,
    provider: "none" | "openai" | "comfyui" = "none",
  ) {
    return this.request(
      "POST",
      `/workspaces/${encodeURIComponent(workspaceId)}/generate`,
      { provider },
    );
  }

  stitch(workspaceId: string) {
    return this.request(
      "POST",
      `/workspaces/${encodeURIComponent(workspaceId)}/stitch`,
      {},
    );
  }

  uploadPanel(
    workspaceId: string,
    sheetId: string,
    panelId: string,
    name: string,
    data: BodyInit,
  ) {
    return this.request(
      "POST",
      `/workspaces/${encodeURIComponent(workspaceId)}/panels/` +
        `${encodeURIComponent(sheetId)}/${encodeURIComponent(panelId)}` +
        `?name=${encodeURIComponent(name)}`,
      undefined,
      data,
    );
  }

  /** Record the scored source-comparison verdict for one panel. */
  verify(
    workspaceId: string,
    sheet: string,
    panel: string,
    status: VerifyStatus,
    scores?: VerifyScores,
    correction?: string,
  ) {
    return this.request(
      "POST",
      `/workspaces/${encodeURIComponent(workspaceId)}/verify`,
      { sheet, panel, status, scores, correction },
    );
  }

  getVerification(workspaceId: string) {
    return this.request(
      "GET",
      `/workspaces/${encodeURIComponent(workspaceId)}/verification`,
    );
  }

  /** URL of a workspace file (keyframe, sheet, report.html…) for <img>/webview. */
  fileUrl(workspaceId: string, relativePath: string): string {
    return (
      `${this.baseUrl}/api/v1/workspaces/${encodeURIComponent(workspaceId)}` +
      `/file?path=${encodeURIComponent(relativePath)}`
    );
  }

  zipUrl(workspaceId: string): string {
    return `${this.baseUrl}/api/v1/workspaces/${encodeURIComponent(workspaceId)}/zip`;
  }

  async downloadZip(workspaceId: string): Promise<ArrayBuffer> {
    const headers: Record<string, string> = {};
    if (this.token) headers["Authorization"] = `Bearer ${this.token}`;
    const res = await this.fetchFn(this.zipUrl(workspaceId), { headers });
    if (!res.ok) throw new YtClonerError(res.status, "http_error", `HTTP ${res.status}`);
    return res.arrayBuffer();
  }
}

/*
 * Usage — the full flow your app drives:
 *
 *   const client = new YtClonerClient({ token: process.env.YT_CLONER_API_TOKEN });
 *   await client.health();
 *   const { job_id } = await client.createJobFromYoutube("https://youtube.com/shorts/…");
 *   const job = await client.waitForJob(job_id, { onLog: (l) => console.log(l) });
 *   const ws = await client.getWorkspace(job.workspace_id!);
 *   // ws.keyframes / ws.spec / ws.prompts → your vision model fills the spec,
 *   // your image model (or the user) produces panels from ws.prompts:
 *   await client.saveSpec(job.workspace_id!, filledSpec);
 *   await client.uploadPanel(job.workspace_id!, "character_the-officer", "hero",
 *                            "hero.png", panelBytes);
 *   await client.verify(job.workspace_id!, "character_the-officer", "hero", "pass",
 *                       { face_features: 5, proportions: 5, outfit: 5,
 *                         palette: 4, line_shading: 5, medium: 5 });
 *   const zip = await client.downloadZip(job.workspace_id!);
 */
