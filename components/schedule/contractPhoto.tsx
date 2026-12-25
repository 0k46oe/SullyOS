import React, { useRef, useState } from 'react';
import { useOS } from '../../context/OSContext';
import { putImageBlob } from '../../utils/blobRef';
import { processImageToBlob } from '../../utils/file';

export async function savePhotoWidgetImage(file: File) {
    return putImageBlob(await processImageToBlob(file, { maxWidth: 800, quality: 0.9 }));
}

export function usePhotoPicker(onPicked: (token: string) => void) {
    const { addToast } = useOS();
    const inputRef = useRef<HTMLInputElement>(null);
    const callback = useRef(onPicked);
    callback.current = onPicked;
    const [reading, setReading] = useState(false);
    const handleChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (!file) return;
        setReading(true);
        try { callback.current(await savePhotoWidgetImage(file)); }
        catch { addToast('图片没能读取，换一张试试', 'error'); }
        finally { setReading(false); }
    };
    return {
        reading,
        open: () => { if (!reading) inputRef.current?.click(); },
        input: <input ref={inputRef} type="file" accept="image/*" className="hidden" tabIndex={-1} aria-hidden="true" onChange={handleChange} />,
    };
}
