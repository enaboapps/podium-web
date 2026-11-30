interface SavePickerWindow extends Window {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{
    createWritable(): Promise<{
      write(data: Blob): Promise<void>;
      close(): Promise<void>;
      abort(): Promise<void>;
    }>;
  }>;
}

/**
 * Whether saving has to go through the share sheet: the installed iOS app
 * ignores `download` links, and "Save to Files" there is the only way to keep
 * a file. Everywhere else a normal download works.
 */
export function savesViaShareSheet(): boolean {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true &&
    typeof navigator.canShare === 'function'
  );
}

/** Hand a file to the user. Call from a tap: sharing needs a user gesture. */
export async function saveFile(file: File): Promise<void> {
  const pickerWindow = window as SavePickerWindow;
  if (typeof pickerWindow.showSaveFilePicker === 'function') {
    // Open before any asynchronous work to preserve the click's user activation.
    let handle;
    try {
      handle = await pickerWindow.showSaveFilePicker({
        suggestedName: file.name,
        types: [{ description: 'MP3 audio', accept: { 'audio/mpeg': ['.mp3'] } }],
      });
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      throw error;
    }
    const writable = await handle.createWritable();
    try {
      await writable.write(file);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => undefined);
      throw error;
    }
    return;
  }

  if (savesViaShareSheet() && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      throw err;
    }
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
