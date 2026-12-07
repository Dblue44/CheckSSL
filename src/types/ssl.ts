export type SslCheckStatus =
  | "queued"
  | "checking"
  | "valid"
  | "expiring"
  | "expired"
  | "invalid"
  | "error";

export type SslServerStatus = Exclude<SslCheckStatus, "queued" | "checking">;

export interface ParsedTarget {
  id: string;
  input: string;
  host: string;
  port: number;
  displayHost: string;
}

export interface CertificateInfo {
  subjectCN: string | null;
  subjectOrg: string | null;
  issuerCN: string | null;
  issuerOrg: string | null;
  validFrom: string;
  validTo: string;
  daysRemaining: number;
  serialNumber: string | null;
  fingerprint256: string | null;
  subjectAltNames: string[];
  protocol: string | null;
  cipher: string | null;
  bits: number | null;
  authorized: boolean;
  authorizationError: string | null;
  authorizationErrorLabel: string | null;
  chainLength: number;
  issuerChain: string[];
}

export interface SslCheckResult {
  id: string;
  input: string;
  host: string;
  port: number;
  displayHost: string;
  resolvedIp: string | null;
  status: SslCheckStatus;
  checkedAt: string | null;
  durationMs: number | null;
  certificate: CertificateInfo | null;
  error: string | null;
  errorCode: string | null;
}

export interface SslCheckApiResponse {
  id: string;
  input: string;
  host: string;
  port: number;
  displayHost: string;
  resolvedIp: string | null;
  status: SslServerStatus;
  checkedAt: string;
  durationMs: number;
  certificate: CertificateInfo | null;
  error: string | null;
  errorCode: string | null;
}
