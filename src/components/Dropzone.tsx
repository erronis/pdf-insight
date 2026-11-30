import { useId, useState, type ChangeEvent, type DragEvent } from 'react';
import styles from './Dropzone.module.css';

interface DropzoneProps {
  onFiles: (files: FileList) => void;
}

/**
 * A real <input type="file"> (keyboard: Tab, then Enter or Space opens the picker) with a large
 * label that is also the drag & drop target.
 */
export function Dropzone({ onFiles }: DropzoneProps) {
  const inputId = useId();
  const hintId = useId();
  const [isDragging, setIsDragging] = useState(false);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const { files } = event.target;
    if (files !== null) onFiles(files);
    // Clearing the value lets the user pick the same file again (e.g. after an error).
    event.target.value = '';
  }

  function handleDragOver(event: DragEvent<HTMLLabelElement>) {
    // Without preventDefault the browser refuses the drop.
    event.preventDefault();
    setIsDragging(true);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    onFiles(event.dataTransfer.files);
  }

  return (
    <div className={styles.wrapper}>
      <input
        id={inputId}
        className={`visually-hidden ${styles.input}`}
        type="file"
        accept="application/pdf,.pdf"
        aria-describedby={hintId}
        onChange={handleChange}
      />
      <label
        htmlFor={inputId}
        className={`${styles.zone} ${isDragging ? styles.dragging : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <span className={styles.icon} aria-hidden="true">
          📄
        </span>
        <span className={styles.title}>Przeciągnij plik PDF tutaj albo kliknij, aby wybrać</span>
        <span id={hintId} className={styles.hint}>
          Tylko PDF, maks. 10 MB
        </span>
      </label>
    </div>
  );
}
