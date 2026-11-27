import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

type Props = {
	address: string;
	size?: number;
};

export const OperatorAddressQr = ({ address, size = 160 }: Props) => {
	const [dataUrl, setDataUrl] = useState<string | null>(null);
	const [error, setError] = useState(false);

	useEffect(() => {
		let cancelled = false;
		setError(false);
		setDataUrl(null);
		void QRCode.toDataURL(address, {
			width: size,
			margin: 1,
			errorCorrectionLevel: "M",
		})
			.then((url) => {
				if (!cancelled) {
					setDataUrl(url);
				}
			})
			.catch(() => {
				if (!cancelled) {
					setError(true);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [address, size]);

	if (error) {
		return (
			<p className="text-xs text-muted-foreground text-center">
				QR code unavailable
			</p>
		);
	}

	if (!dataUrl) {
		return (
			<div
				className="flex items-center justify-center rounded-md border bg-muted/30"
				style={{ width: size, height: size }}
			>
				<Loader2 className="size-5 animate-spin text-muted-foreground" />
			</div>
		);
	}

	return (
		<img
			src={dataUrl}
			width={size}
			height={size}
			alt="QR code for operator wallet address"
			className="rounded-md border bg-white p-2"
		/>
	);
};