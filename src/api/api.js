// src/api/api.js
import axios from 'axios';

// Use environment variable or fallback to localhost
const BASE_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8001';

// Helper to extract text from response
const extractTextFromResponse = (output) => {
  if (typeof output === 'string') {
    return output;
  }
  if (output && typeof output === 'object') {
    // Handle {type: "...", message: "..."} format from staff mode
    if (output.message) return output.message;
    if (output.text) return output.text;
    if (output.content) return output.content;
    return JSON.stringify(output, null, 2);
  }
  return String(output || "No response");
};

export const sendMessageToBot = async (message, token = null) => {
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    const response = await axios.post(`${BASE_URL}/chat`, message, { headers });
    const output = response.data?.output;
    return extractTextFromResponse(output);
  } catch (err) {
    console.error("Error sending message:", err);
    return "Something went wrong. Try again.";
  }
};
