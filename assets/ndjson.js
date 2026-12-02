// Network reads may end inside a JSON record or a UTF-8 character.
async function* readNDJSONLines(stream) {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    try {
        while (true) {
            const { done, value } = await reader.read();
            pending += done ? decoder.decode() : decoder.decode(value, { stream: true });
            const lines = pending.split('\n');
            pending = lines.pop();
            for (const line of lines) {
                if (line.trim()) yield line;
            }
            if (done) {
                if (pending.trim()) yield pending;
                break;
            }
        }
    } finally {
        reader.releaseLock();
    }
}

if (typeof module !== 'undefined') module.exports = { readNDJSONLines };
