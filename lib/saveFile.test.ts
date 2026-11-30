import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveFile } from './saveFile';

const file = new File(['speech'], 'my-talk.mp3', { type: 'audio/mpeg' });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('saveFile', () => {
  it('opens the picker immediately and writes the file to the selected location', async () => {
    const writable = { write: vi.fn(), close: vi.fn(), abort: vi.fn() };
    const picker = vi.fn().mockResolvedValue({ createWritable: vi.fn().mockResolvedValue(writable) });
    vi.stubGlobal('showSaveFilePicker', picker);
    const pending = saveFile(file);
    expect(picker).toHaveBeenCalledWith({ suggestedName: file.name, types: [{ description: 'MP3 audio', accept: { 'audio/mpeg': ['.mp3'] } }] });
    await pending;
    expect(writable.write).toHaveBeenCalledWith(file);
    expect(writable.close).toHaveBeenCalledOnce();
    expect(writable.abort).not.toHaveBeenCalled();
  });

  it('does not start a fallback download when the picker is cancelled', async () => {
    vi.stubGlobal('showSaveFilePicker', vi.fn().mockRejectedValue(new DOMException('Cancelled', 'AbortError')));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click');
    await expect(saveFile(file)).resolves.toBeUndefined();
    expect(click).not.toHaveBeenCalled();
  });

  it('aborts a failed write and reports the error without downloading elsewhere', async () => {
    const error = new Error('Disk full');
    const writable = { write: vi.fn().mockRejectedValue(error), close: vi.fn(), abort: vi.fn().mockResolvedValue(undefined) };
    vi.stubGlobal('showSaveFilePicker', vi.fn().mockResolvedValue({ createWritable: vi.fn().mockResolvedValue(writable) }));
    await expect(saveFile(file)).rejects.toBe(error);
    expect(writable.abort).toHaveBeenCalledOnce();
    expect(writable.close).not.toHaveBeenCalled();
  });

  it('uses a named browser download when no picker is available and releases the URL', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('showSaveFilePicker', undefined);
    const createObjectURL = vi.fn().mockReturnValue('blob:download');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe(file.name);
      expect(this.href).toBe('blob:download');
      expect(this.isConnected).toBe(true);
    });
    await saveFile(file);
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a')).toBeNull();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:download');
  });
});
