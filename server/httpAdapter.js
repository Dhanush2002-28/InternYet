function isWebRequest(request) {
  return typeof request?.headers?.get === "function"
    && typeof request?.json === "function";
}

async function toWebRequest(request) {
  if (isWebRequest(request)) return request;

  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers || {})) {
    if (value !== undefined) {
      headers.set(name, Array.isArray(value) ? value.join(", ") : String(value));
    }
  }

  const method = String(request.method || "GET").toUpperCase();
  let body;
  if (method !== "GET" && method !== "HEAD") {
    if (request.body !== undefined) {
      const parsedBody = request.body;
      body = parsedBody === null
        ? "null"
        : typeof parsedBody === "string" || parsedBody instanceof Uint8Array
          ? parsedBody
          : JSON.stringify(parsedBody);
    } else {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      if (chunks.length) body = Buffer.concat(chunks);
    }
  }

  const host = headers.get("host") || "localhost";
  return new Request(new URL(request.url || "/", `https://${host}`), {
    method,
    headers,
    body
  });
}

function toResponseAdapter(response) {
  if (
    typeof response?.status === "function"
    && typeof response?.json === "function"
    && typeof response?.end === "function"
  ) {
    return response;
  }

  let statusCode = 200;
  return {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      response.statusCode = statusCode;
      response.setHeader("content-type", "application/json; charset=utf-8");
      response.end(JSON.stringify(payload));
    },
    end() {
      response.statusCode = statusCode;
      response.end();
    }
  };
}

export async function invokeWithVercelAdapters(request, response, handler) {
  const adaptedResponse = toResponseAdapter(response);
  let adaptedRequest;
  try {
    adaptedRequest = await toWebRequest(request);
  } catch (error) {
    console.error("Could not adapt serverless API request:", error);
    adaptedResponse.status(400).json({ error: "Request could not be processed." });
    return;
  }
  return handler(adaptedRequest, adaptedResponse);
}
