"use client";

import { QRCodeSVG } from "qrcode.react";
import { Modal, ModalActions } from "./overlay";
import { Button } from "./ui";

/** The class code as a QR students can scan, with the code itself underneath. */
export function JoinCodeQrModal({ title, joinCode, onClose }: { title: string; joinCode: string; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="flex flex-col items-center gap-4">
        <QRCodeSVG value={joinCode} size={220} marginSize={2} title={`Class code ${joinCode}`} />
        <p className="font-mono text-xl font-bold tracking-[0.2em]">{joinCode}</p>
      </div>
      <ModalActions>
        <Button onClick={onClose}>Done</Button>
      </ModalActions>
    </Modal>
  );
}
