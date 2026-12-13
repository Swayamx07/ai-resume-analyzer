import axios from "axios";

const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

API.interceptors.request.use((req) => {
    const token = localStorage.getItem("token");

    if (token) {
        req.headers.Authorization = `Bearer ${token}`;
    }

    return req;
});

API.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            const requestUrl = error.config?.url || "";
            // Do not redirect on login or register failure so error message displays
            const isAuthEndpoint =
                requestUrl.includes("/auth/login") ||
                requestUrl.includes("/auth/register");

            if (!isAuthEndpoint) {
                localStorage.removeItem("token");
                localStorage.removeItem("user");

                if (typeof window !== "undefined" && window.location.pathname !== "/login") {
                    window.location.href = "/login";
                }
            }
        }

        return Promise.reject(error);
    }
);

export default API;
