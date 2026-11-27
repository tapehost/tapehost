import { render } from "@react-email/components";
import { Resend } from "resend";
import AccountDeletionCodeTemplate from "../emails/emails/account-deletion-code";
import InvitationEmail from "../emails/emails/invitation";
import VerifyEmailTemplate from "../emails/emails/verify-email";
import { resolveAuthEmailFromAddress } from "../lib/auth-email-delivery";
import { sendEmailNotification } from "../utils/notifications/utils";

export const sendEmail = async ({
	email,
	subject,
	text,
	attachments,
}: {
	email: string;
	subject: string;
	text: string;
	attachments?: { filename: string; content: Buffer }[];
}) => {
	const resendApiKey = process.env.RESEND_API_KEY?.trim();
	const fromAddress = resolveAuthEmailFromAddress();

	if (resendApiKey) {
		if (!fromAddress) {
			throw new Error(
				"Set SMTP_FROM_ADDRESS or RESEND_FROM_ADDRESS when using RESEND_API_KEY.",
			);
		}
		const client = new Resend(resendApiKey);
		const result = await client.emails.send({
			from: fromAddress,
			to: [email],
			subject,
			html: text,
			attachments: attachments?.map((file) => ({
				filename: file.filename,
				content: file.content,
			})),
		});
		if (result.error) {
			throw new Error(result.error.message);
		}
		return true;
	}

	const smtpServer = process.env.SMTP_SERVER?.trim();
	if (!smtpServer) {
		throw new Error("Configure RESEND_API_KEY or SMTP_SERVER to send email.");
	}

	await sendEmailNotification(
		{
			fromAddress,
			toAddresses: [email],
			smtpServer,
			smtpPort: Number(process.env.SMTP_PORT),
			username: process.env.SMTP_USERNAME || "",
			password: process.env.SMTP_PASSWORD || "",
		},
		subject,
		text,
		attachments,
	);

	return true;
};

export const sendVerificationEmail = async ({
	userName,
	email,
	verificationUrl,
}: {
	userName: string;
	email: string;
	verificationUrl: string;
}) => {
	const html = await render(
		VerifyEmailTemplate({
			userName: userName || "User",
			verificationUrl,
		}),
	);
	await sendEmail({
		email,
		subject: "Verify your email",
		text: html,
	});
};

export const renderInvitationEmail = async ({
	email,
	inviteLink,
	organizationName,
}: {
	email: string;
	inviteLink: string;
	organizationName: string;
}) => {
	return render(
		InvitationEmail({
			inviteLink,
			toEmail: email,
			organizationName,
		}),
	);
};

export const sendInvitationEmail = async ({
	email,
	inviteLink,
	organizationName,
}: {
	email: string;
	inviteLink: string;
	organizationName: string;
}) => {
	const html = await renderInvitationEmail({
		email,
		inviteLink,
		organizationName,
	});
	await sendEmail({
		email,
		subject: `You've been invited to join ${organizationName} on Tapehost`,
		text: html,
	});
};

export const sendAuthOtpEmail = async ({
	email,
	otp,
	purpose,
	expiresInMinutes = 5,
}: {
	email: string;
	otp: string;
	purpose: "sign-in" | "email-verification" | "forget-password";
	expiresInMinutes?: number;
}) => {
	const subject =
		purpose === "sign-in"
			? "Your Tapehost sign-in code"
			: purpose === "email-verification"
				? "Verify your Tapehost email"
				: "Reset your Tapehost password";
	const text = `
		<p>Your verification code is <strong>${otp}</strong>.</p>
		<p>It expires in ${expiresInMinutes} minutes. If you did not request this email, you can ignore it.</p>
	`;
	await sendEmail({ email, subject, text });
};

export const sendAccountDeletionCodeEmail = async ({
	email,
	userName,
	code,
	expiresInMinutes,
}: {
	email: string;
	userName: string;
	code: string;
	expiresInMinutes: number;
}) => {
	const html = await render(
		AccountDeletionCodeTemplate({
			userName: userName || "User",
			code,
			expiresInMinutes,
		}),
	);
	await sendEmail({
		email,
		subject: `${code} is your account deletion code`,
		text: html,
	});
};
