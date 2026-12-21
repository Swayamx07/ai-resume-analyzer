import { jwtDecode } from "jwt-decode";

const TOKEN_KEY = "token";
const USER_KEY = "user";

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getValidToken() {
  const raw = localStorage.getItem(TOKEN_KEY);
  if (typeof raw !== "string") return null;

  const token = raw.trim();
  if (!token || token === "undefined" || token === "null") {
    clearAuthSession();
    return null;
  }

  try {
    const decoded = jwtDecode(token);
    if (!decoded || typeof decoded !== "object") {
      clearAuthSession();
      return null;
    }

    if (typeof decoded.exp === "number" && decoded.exp * 1000 <= Date.now()) {
      clearAuthSession();
      return null;
    }

    return token;
  } catch {
    clearAuthSession();
    return null;
  }
}

export function hasValidSession() {
  return Boolean(getValidToken());
}

export function extractApiErrorMessage(err, fallback) {
  const serverMessage = err?.response?.data?.message;
  if (typeof serverMessage === "string" && serverMessage.trim()) {
    return serverMessage;
  }

  if (!err?.response) {
    return "Cannot reach the server. Please verify the backend API is running and try again.";
  }

  if (err.response.status === 429) {
    return "Too many attempts. Please wait a few minutes and try again.";
  }

  return fallback;
}
