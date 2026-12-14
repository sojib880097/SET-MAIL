export function copyToClipboardSync(text: string): boolean {
  if (!text) return false;
  let copied = false;

  // 1. Synchronous execCommand via persistent offscreen textarea (reliable inside mobile tap gestures)
  try {
    const helper = document.getElementById('sync-clipboard-helper') as HTMLTextAreaElement | null;
    if (helper) {
      helper.value = text;
      helper.removeAttribute('readonly');
      helper.focus({ preventScroll: true });
      helper.select();
      helper.setSelectionRange(0, text.length);
      copied = document.execCommand('copy');
      helper.blur();
    }
  } catch {
    copied = false;
  }

  // 2. Fallback temporary input element
  if (!copied) {
    try {
      const tempInput = document.createElement('input');
      tempInput.type = 'text';
      tempInput.value = text;
      tempInput.style.position = 'fixed';
      tempInput.style.top = '0';
      tempInput.style.left = '0';
      tempInput.style.opacity = '0.01';
      document.body.appendChild(tempInput);
      tempInput.focus({ preventScroll: true });
      tempInput.select();
      tempInput.setSelectionRange(0, text.length);
      copied = document.execCommand('copy');
      document.body.removeChild(tempInput);
    } catch {
      copied = false;
    }
  }

  // 3. Modern async Clipboard API inside user gesture
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).catch(() => {
      // Ignore if permission denied; sync fallback already executed
    });
    copied = true;
  }

  return copied;
}
