import { render } from "@react-email/components";
import { Resend } from "resend";
import AccountDeletionCodeTemplate from "../emails/emails/account-deletion-code";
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
	// Plain HTML: react-email JSX needs React in scope in the API bundle.
	return `
		<p>You have been invited to join <strong>${organizationName}</strong> on Tapehost.</p>
		<p>Sent to: ${email}</p>
		<p><a href="${inviteLink}">Accept invitation</a></p>
		<p>If you did not expect this email, you can ignore it.</p>
	`;
};

const membersPageUrl = () => {
	const appUrl =
		process.env.TAPEHOST_PUBLIC_URL?.trim() ||
		process.env.BETTER_AUTH_URL?.trim() ||
		"http://localhost:5173";
	return `${appUrl.replace(/\/$/, "")}/users`;
};

export const sendMemberJoinedNotificationEmail = async ({
	ownerEmail,
	organizationName,
	memberName,
	memberEmail,
	memberRole,
}: {
	ownerEmail: string;
	organizationName: string;
	memberName: string;
	memberEmail: string;
	memberRole: string;
}) => {
	const subject = `${memberName} joined ${organizationName}`;
	const text = `
		<p><strong>${memberName}</strong> accepted your invitation and joined <strong>${organizationName}</strong> as <strong>${memberRole}</strong>.</p>
		<p>Account: ${memberEmail}</p>
		<p><a href="${membersPageUrl()}">View members</a></p>
	`;
	await sendEmail({ email: ownerEmail, subject, text });
};

export const sendInvitationDeclinedOwnerEmail = async ({
	ownerEmail,
	organizationName,
	inviteeName,
	invitationEmail,
}: {
	ownerEmail: string;
	organizationName: string;
	inviteeName: string;
	invitationEmail: string;
}) => {
	const subject = `${inviteeName} declined your invitation to ${organizationName}`;
	const text = `
		<p><strong>${inviteeName}</strong> declined the invitation to join <strong>${organizationName}</strong>.</p>
		<p>Invite was sent to: ${invitationEmail}</p>
		<p><a href="${membersPageUrl()}">View invitations</a></p>
	`;
	await sendEmail({ email: ownerEmail, subject, text });
};

export const sendOrganizationOwnershipTransferredEmail = async ({
	newOwnerEmail,
	organizationName,
	previousOwnerName,
}: {
	newOwnerEmail: string;
	organizationName: string;
	previousOwnerName: string;
}) => {
	const subject = `You are now the owner of ${organizationName}`;
	const text = `
		<p><strong>${previousOwnerName}</strong> transferred ownership of <strong>${organizationName}</strong> to you.</p>
		<p><a href="${membersPageUrl()}">Open organization settings</a></p>
	`;
	await sendEmail({ email: newOwnerEmail, subject, text });
};

export const sendMemberLeftOwnerEmail = async ({
	ownerEmail,
	organizationName,
	memberName,
	memberEmail,
	memberRole,
}: {
	ownerEmail: string;
	organizationName: string;
	memberName: string;
	memberEmail: string;
	memberRole: string;
}) => {
	const subject = `${memberName} left ${organizationName}`;
	const text = `
		<p><strong>${memberName}</strong> left <strong>${organizationName}</strong> (role: <strong>${memberRole}</strong>).</p>
		<p>Account: ${memberEmail}</p>
		<p><a href="${membersPageUrl()}">View members</a></p>
	`;
	await sendEmail({ email: ownerEmail, subject, text });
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
