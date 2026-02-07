import axios from "axios";
import { apiConfig } from "../config/apiConfig";

export const apiClient = axios.create({
  baseURL: apiConfig.baseURL,
  timeout: 15000,
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error("API error", error);
    return Promise.reject(error);
  },
);