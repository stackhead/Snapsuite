'use client';

import { useState, useRef } from 'react';
import { Music, Upload } from 'lucide-react';
import { toast } from 'sonner';

function encodeWAV(audioBuffer: AudioBuffer): ArrayBuffer {
  const numCh = audioBuffer.numberOfChannels;
  const sr = audioBuffer.sampleRate;
  const len = audioBuffer.length;
  const buf = new ArrayBuffer(44 + len * numCh * 2);
  const v = new DataView(buf);
  const write = (off: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  write(0, 'RIFF'); v.setUint32(4, 36 + len * numCh * 2, true);
  write(8, 'WAVE'); write(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, numCh, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * numCh * 2, true); v.setUint16(32, numCh * 2, true);
  v.setUint16(34, 16, true); write(36, 'data');
  v.setUint32(40, len * numCh * 2, true);
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, audioBuffer.getChannelData(c)[i]));
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true); off += 2;
    }
  }
  return buf;
}

type Status = 'idle' | 'reading' | 'decoding' | 'encoding' | 'done' | 'error';

const STATUS_LABEL: Record<Status, string> = {
  idle: '',
  reading: 'Reading file…',
  decoding: 'Decoding audio…',
  encoding: 'Encoding WAV…',
  done: 'Done!',
  error: 'Error — please try again',
};

interface VideoFile {
  file: File;
}

export function VideoAudio() {
  const [videoFile, setVideoFile] = useState<VideoFile | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const inputRef = useRef<HTMLInputElement>(null);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { setVideoFile({ file }); setStatus('idle'); }
  };

  const handleExtract = async () => {
    if (!videoFile) return;
    setStatus('reading');
    try {
      const arrayBuffer = await videoFile.file.arrayBuffer();
      setStatus('decoding');
      const audioCtx = new AudioContext();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      setStatus('encoding');
      const wavBuffer = encodeWAV(audioBuffer);
      const blob = new Blob([wavBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const baseName = videoFile.file.name.replace(/\.[^.]+$/, '');
      a.href = url;
      a.download = `${baseName}.wav`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus('done');
      toast.success('WAV audio downloaded!');
    } catch (err) {
      console.error(err);
      setStatus('error');
      toast.error('Failed to extract audio. Make sure the file contains an audio track.');
    }
  };

  const isProcessing = status === 'reading' || status === 'decoding' || status === 'encoding';

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
        <Music className="h-5 w-5" style={{ color: 'rgb(239,68,68)' }} />
        Video → Audio
      </h2>

      {/* Drop zone */}
      <div
        className="border-2 border-dashed border-border rounded-xl p-8 text-center cursor-pointer hover:border-red-500/50 hover:bg-red-500/5 transition-colors"
        onClick={() => inputRef.current?.click()}
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { setVideoFile({ file: f }); setStatus('idle'); } }}
        onDragOver={e => e.preventDefault()}
      >
        <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
        <p className="text-muted-foreground text-sm">Drop a video or click to select</p>
        <p className="text-muted-foreground/80 text-xs mt-1">MP4, WebM, MOV and other video files</p>
        <input ref={inputRef} type="file" accept="video/*" className="hidden" onChange={handleFileChange} />
      </div>

      {/* File info */}
      {videoFile && (
        <div className="bg-muted/50 rounded-xl p-3 border border-border">
          <p className="text-sm text-foreground truncate">{videoFile.file.name}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{formatBytes(videoFile.file.size)}</p>
        </div>
      )}

      {/* Status */}
      {status !== 'idle' && (
        <div className={`text-sm font-medium ${status === 'done' ? 'text-green-600' : status === 'error' ? 'text-red-600' : 'text-yellow-600'}`}>
          {STATUS_LABEL[status]}
        </div>
      )}

      {videoFile && (
        <button
          onClick={handleExtract}
          disabled={isProcessing}
          className="w-full flex items-center justify-center gap-2 font-medium rounded-lg py-2.5 text-sm transition-colors disabled:opacity-50 text-foreground"
          style={{ backgroundColor: 'rgb(239,68,68)' }}
        >
          <Music className="h-4 w-4" />
          {isProcessing ? STATUS_LABEL[status] : 'Extract Audio (WAV)'}
        </button>
      )}

      <p className="text-xs text-muted-foreground">Output is WAV format. Works with MP4, WebM, MOV files.</p>
    </div>
  );
}
