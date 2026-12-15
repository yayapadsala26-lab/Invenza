
export const API_URL = "http://localhost:5000";

type ApiRequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
};

export async function apiRequest<T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const headers = new Headers(options.headers);

  headers.set("Accept", "application/json");

  let requestBody: BodyInit | undefined;

  if (options.body !== undefined) {
    if (options.body instanceof FormData) {
      requestBody = options.body;
    } else {
      headers.set("Content-Type", "application/json");
      requestBody = JSON.stringify(options.body);
    }
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
    body: requestBody,
  });

  const responseText = await response.text();

  let data: unknown;

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = responseText;
    }
  }

  if (!response.ok) {
    let message = "Something went wrong.";

    if (typeof data === "string") {
      message = data;
    } else if (
      typeof data === "object" &&
      data !== null &&
      "message" in data
    ) {
      message = String(data.message);
    }

    throw new Error(
      `API request failed (${response.status}): ${message}`
    );
  }

  return data as T;
}

export async function checkBackend() {
  try {
    return await apiRequest<{
      success: boolean;
      message: string;
    }>("/api/health");
  } catch (error) {
    console.error("API Error:", error);
    return null;
  }
}
