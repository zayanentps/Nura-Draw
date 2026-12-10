import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

const PORT = parseInt(process.env.PORT || '3000', 10);
const isDev = process.env.NODE_ENV !== 'production';

// Room state storage for real-time collaboration
interface UserSession {
  id: string;
  name: string;
  color: string;
  cursor?: { x: number; y: number };
  ws: WebSocket;
  roomId: string;
}

interface RoomData {
  canvasData: any | null;
  users: Map<string, UserSession>;
  updatedAt: number;
}

const rooms = new Map<string, RoomData>();

function getOrCreateRoom(roomId: string): RoomData {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, {
      canvasData: null,
      users: new Map(),
      updatedAt: Date.now(),
    });
  }
  return rooms.get(roomId)!;
}

wss.on('connection', (ws: WebSocket) => {
  let currentUser: UserSession | null = null;

  ws.on('message', (message: string) => {
    try {
      const data = JSON.parse(message.toString());
      const { type, payload } = data;

      switch (type) {
        case 'join': {
          const { roomId = 'default-room', userId, userName, userColor } = payload;
          const room = getOrCreateRoom(roomId);

          currentUser = {
            id: userId,
            name: userName || `Designer ${Math.floor(Math.random() * 1000)}`,
            color: userColor || '#00a86b',
            ws,
            roomId,
          };
          room.users.set(userId, currentUser);

          // 1. Send initial room state to the newly joined client
          const userList = Array.from(room.users.values()).map(u => ({
            id: u.id,
            name: u.name,
            color: u.color,
            cursor: u.cursor,
          }));

          ws.send(JSON.stringify({
            type: 'room:init',
            payload: {
              roomId,
              canvasData: room.canvasData,
              users: userList,
            },
          }));

          // 2. Broadcast user-joined to all other users in this room
          broadcastToRoom(roomId, ws, {
            type: 'user:joined',
            payload: {
              user: {
                id: currentUser.id,
                name: currentUser.name,
                color: currentUser.color,
              },
            },
          });
          break;
        }

        case 'cursor:move': {
          if (!currentUser) return;
          const room = rooms.get(currentUser.roomId);
          if (!room) return;
          currentUser.cursor = payload.cursor;

          broadcastToRoom(currentUser.roomId, ws, {
            type: 'cursor:updated',
            payload: {
              userId: currentUser.id,
              cursor: payload.cursor,
            },
          });
          break;
        }

        case 'canvas:update': {
          if (!currentUser) return;
          const room = rooms.get(currentUser.roomId);
          if (!room) return;

          // Store latest canvas JSON state
          room.canvasData = payload.canvasData;
          room.updatedAt = Date.now();

          // Broadcast delta or sync to all peers in the room
          broadcastToRoom(currentUser.roomId, ws, {
            type: 'canvas:updated',
            payload: {
              senderId: currentUser.id,
              action: payload.action || 'sync',
              targetId: payload.targetId,
              objectData: payload.objectData,
              canvasData: payload.canvasData,
            },
          });
          break;
        }

        case 'canvas:event': {
          if (!currentUser) return;
          broadcastToRoom(currentUser.roomId, ws, {
            type: 'canvas:event',
            payload: {
              senderId: currentUser.id,
              eventType: payload.eventType,
              data: payload.data,
            },
          });
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('Error handling WebSocket message:', err);
    }
  });

  ws.on('close', () => {
    if (currentUser) {
      const room = rooms.get(currentUser.roomId);
      if (room) {
        room.users.delete(currentUser.id);
        broadcastToRoom(currentUser.roomId, null, {
          type: 'user:left',
          payload: { userId: currentUser.id },
        });

        if (room.users.size === 0) {
          // Keep canvas data alive for 1 hour even if empty
        }
      }
    }
  });
});

function broadcastToRoom(roomId: string, senderWs: WebSocket | null, messageObj: any) {
  const room = rooms.get(roomId);
  if (!room) return;
  const msgString = JSON.stringify(messageObj);

  for (const client of room.users.values()) {
    if (client.ws !== senderWs && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(msgString);
    }
  }
}

// REST endpoints
app.use(express.json({ limit: '50mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    activeRooms: rooms.size,
  });
});

app.get('/api/rooms/:roomId', (req, res) => {
  const room = rooms.get(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  return res.json({
    roomId: req.params.roomId,
    userCount: room.users.size,
    hasCanvas: !!room.canvasData,
    updatedAt: room.updatedAt,
  });
});

const ALLOWED_VECTOR_STYLES = new Set([
  'flat_vector',
  'minimalist_logo',
  'badge_emblem',
  'line_art',
  'isometric',
]);

function extractAndSanitizeSvg(rawText: string): string | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const fenced = rawText.replace(/```(?:svg|xml)?\s*/gi, '').replace(/```/g, '').trim();
  const match = fenced.match(/<svg[\s\S]*<\/svg>/i);
  if (!match) return null;
  let svg = match[0];
  // Strip active script/foreignObject/image/event handlers for safe vector parsing
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<image\b[^>]*?(?:\/>|>[\s\S]*?<\/image>)/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:javascript|vbscript|data):/gi, '');
  if (!svg.toLowerCase().includes('<svg')) return null;
  return svg;
}

app.post('/api/ai/generate-vector', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(503).json({
        error: 'AI generation service is currently unavailable. Please configure server credentials.',
      });
    }

    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const rawStyle = typeof req.body?.style === 'string' ? req.body.style.trim() : 'flat_vector';
    if (!rawPrompt || rawPrompt.length > 500) {
      return res.status(400).json({
        error: 'Please provide a prompt between 1 and 500 characters.',
      });
    }
    const style = ALLOWED_VECTOR_STYLES.has(rawStyle) ? rawStyle : 'flat_vector';

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const styleHints: Record<string, string> = {
      flat_vector: 'clean flat vector shapes, crisp geometric fills, no raster filters',
      minimalist_logo: 'minimalist modern logo mark, bold simple geometry, balanced negative space',
      badge_emblem: 'vector badge/emblem with framed border, layered accents, and clean shapes',
      line_art: 'clean monochrome vector line art with consistent stroke widths and no heavy fills',
      isometric: 'isometric 30-degree vector illustration using crisp faceted polygons and shading',
    };

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Generate a clean, editable standalone SVG vector illustration for: "${rawPrompt}". Style: ${styleHints[style]}.`,
      config: {
        systemInstruction:
          'Output ONLY raw valid SVG markup starting with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240"> and ending with </svg>. Use clean vector primitives (<path>, <rect>, <circle>, <ellipse>, <polygon>, <polyline>, <g>) with explicit hex fill/stroke colors. Never include <script>, <image>, <foreignObject>, external URLs, or markdown fences.',
      },
    });

    const svg = extractAndSanitizeSvg(response.text || '');
    if (!svg) {
      return res.status(502).json({
        error: 'The AI service did not return valid SVG vector markup. Please try refining your prompt.',
      });
    }

    return res.json({ svg });
  } catch (err: any) {
    const status = Number(err?.status) || 502;
    const message =
      status === 429
        ? 'AI generation quota exceeded. Please try again shortly.'
        : 'Failed to generate vector artwork from AI service.';
    return res.status(status >= 400 && status < 600 ? status : 502).json({ error: message });
  }
});

async function startServer() {
  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NuraDraw server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
