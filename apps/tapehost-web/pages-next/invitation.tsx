import {
	STRONG_PASSWORD_MESSAGE,
	STRONG_PASSWORD_REGEX,
} from "@tapehost/server/utils/password-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import Link from "next/link";
import { useRouter } from "next/router";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { OnboardingLayout } from "@/components/layouts/onboarding-layout";
import { AcceptInvitationWallet } from "@/components/proprietary/auth/accept-invitation-wallet";
import { AlertBlock } from "@/components/shared/alert-block";
import { AuthPageSkeleton } from "@/components/shared/auth-page-skeleton";
import { Logo, authLogoClassName } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { pushToDataLayer } from "@/lib/analytics";
import { acceptOrganizationInvitation } from "@/lib/invitation/accept-organization-invitation";
import { rejectOrganizationInvitation } from "@/lib/invitation/reject-organization-invitation";
import { savePendingInvitationToken } from "@/lib/invitation/pending-invitation-token";
import { authClient } from "@/lib/auth-client";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
import { useWalletAuthEnabled } from "@/src/hooks/use-wallet-auth-enabled";
import { api } from "@/utils/api";
import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";

const registerSchema = z
	.object({
		name: z.string().min(1, {
			message: "First name is required",
		}),
		lastName: z.string().min(1, {
			message: "Last name is required",
		}),
		email: z
			.string()
			.trim()
			.min(1, {
				message: "Email is required",
			})
			.email({
				message: "Email must be a valid email",
			}),
		password: z
			.string()
			.min(1, {
				message: "Password is required",
			})
			.regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE),
		confirmPassword: z
			.string()
			.min(1, {
				message: "Password is required",
			})
			.refine(
				(confirmPassword) =>
					confirmPassword === "" || confirmPassword.length >= 8,
				{
					message: "Password must be at least 8 characters",
				},
			),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: "Passwords do not match",
		path: ["confirmPassword"],
	});

type Register = z.infer<typeof registerSchema>;

const inviteEmailMatches = (sessionEmail: string, inviteEmail: string) =>
	sessionEmail.trim().toLowerCase() === inviteEmail.trim().toLowerCase();

const Invitation = () => {
	const router = useRouter();
	const { config: whitelabeling } = useWhitelabelingPublic();
	const walletAuthEnabled = useWalletAuthEnabled();
	const { hasConfirmedSession } = useTapehostSession();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: authSession } = useQuery({
		queryKey: ["invitation-auth-session"],
		queryFn: async () => {
			const { data } = await authClient.getSession();
			return data;
		},
		enabled: hasConfirmedSession,
	});

	const token = useMemo(() => {
		const raw = router.query.token;
		const value = Array.isArray(raw) ? raw[0] : raw;
		return typeof value === "string" ? value.trim() : "";
	}, [router.query.token]);

	const {
		data: invite,
		isPending,
		isError,
		error,
	} = api.user.getUserByToken.useQuery(
		{ token },
		{ enabled: token.length > 0, retry: false },
	);

	const loginReturnTo = useMemo(
		() =>
			token
				? `/login?returnTo=${encodeURIComponent(`/invitation?token=${token}`)}`
				: "/login",
		[token],
	);

	const [acceptBusy, setAcceptBusy] = useState(false);
	const [rejectBusy, setRejectBusy] = useState(false);

	useEffect(() => {
		if (!token || !invite || invite.isExpired || invite.status !== "pending") {
			return;
		}
		savePendingInvitationToken(token);
	}, [token, invite]);

	const form = useForm<Register>({
		defaultValues: {
			name: "",
			lastName: "",
			email: "",
			password: "",
			confirmPassword: "",
		},
		resolver: zodResolver(registerSchema),
	});

	useEffect(() => {
		if (invite?.email) {
			form.reset({
				name: form.getValues("name"),
				lastName: form.getValues("lastName"),
				email: invite.email,
				password: "",
				confirmPassword: "",
			});
		}
	}, [form, invite?.email]);

	const organizationName = invite?.organizationName ?? "this organization";
	const pageTitle = invite?.organizationName
		? `Join ${invite.organizationName}`
		: "Invitation";

	const completeAccept = async () => {
		if (!token || !invite) return;
		setAcceptBusy(true);
		try {
			await acceptOrganizationInvitation(token, invite.organizationId);
			toast.success(`You joined ${organizationName}`);
			await router.replace("/home");
			window.location.reload();
		} catch (acceptError) {
			const message =
				acceptError instanceof Error
					? acceptError.message
					: "Could not accept invitation";
			toast.error(message);
		} finally {
			setAcceptBusy(false);
		}
	};

	const completeReject = async () => {
		if (!token) return;
		setRejectBusy(true);
		try {
			await rejectOrganizationInvitation(token);
			toast.success("Invitation declined");
			await router.replace("/home");
		} catch (rejectError) {
			const message =
				rejectError instanceof Error
					? rejectError.message
					: "Could not decline invitation";
			toast.error(message);
		} finally {
			setRejectBusy(false);
		}
	};

	const onSubmit = async (values: Register) => {
		if (!token) return;
		try {
			const { error: signUpError } = await authClient.signUp.email({
				email: values.email,
				password: values.password,
				name: values.name,
				lastName: values.lastName,
				fetchOptions: {
					headers: {
						"x-tapehost-token": token,
					},
				},
			});

			if (signUpError) {
				toast.error(signUpError.message);
				return;
			}

			await acceptOrganizationInvitation(token, invite?.organizationId);
			toast.success("Account created successfully");
			if (isCloud) {
				pushToDataLayer("sign_up", { method: "invitation" });
			}
			await router.replace("/home");
			window.location.reload();
		} catch {
			toast.error("An error occurred while creating your account");
		}
	};

	const logo = (
		<Link href="/" className="flex flex-row items-center gap-2">
			<Logo
				variant={
					whitelabeling?.loginLogoUrl || whitelabeling?.logoUrl
						? "default"
						: "auth"
				}
				className={authLogoClassName}
				logoUrl={
					whitelabeling?.loginLogoUrl ||
					whitelabeling?.logoUrl ||
					undefined
				}
				logoLightUrl={
					whitelabeling?.loginLogoLightUrl ||
					whitelabeling?.logoLightUrl ||
					undefined
				}
			/>
		</Link>
	);

	if (!token) {
		return (
			<div className="flex h-screen w-full items-center justify-center p-6">
				<div className="flex w-full max-w-md flex-col gap-4">
					<CardTitle className="flex items-center gap-2 text-2xl font-bold">
						{logo}
						Invitation
					</CardTitle>
					<AlertBlock type="error">
						This invitation link is missing a token. Ask the sender for a new
						link.
					</AlertBlock>
					<Button asChild variant="secondary">
						<Link href="/login">Sign in</Link>
					</Button>
				</div>
			</div>
		);
	}

	if (isPending) {
		return (
			<div className="flex h-screen w-full items-center justify-center p-6">
				<div className="w-full max-w-md">
					<AuthPageSkeleton />
				</div>
			</div>
		);
	}

	if (isError || !invite) {
		return (
			<div className="flex h-screen w-full items-center justify-center p-6">
				<div className="flex w-full max-w-md flex-col gap-4">
					<CardTitle className="flex items-center gap-2 text-2xl font-bold">
						{logo}
						Invitation
					</CardTitle>
					<AlertBlock type="error">
						{error?.message ?? "This invitation could not be found."}
					</AlertBlock>
					<Button asChild variant="secondary">
						<Link href="/home">Open app</Link>
					</Button>
				</div>
			</div>
		);
	}

	if (invite.isExpired || invite.status !== "pending") {
		return (
			<div className="flex h-screen w-full items-center justify-center p-6">
				<div className="flex w-full max-w-md flex-col gap-4">
					<CardTitle className="flex items-center gap-2 text-2xl font-bold">
						{logo}
						{pageTitle}
					</CardTitle>
					<AlertBlock type="warning">
						{invite.isExpired
							? "This invitation has expired. Ask an administrator to send a new one."
							: "This invitation is no longer valid."}
					</AlertBlock>
					<Button asChild variant="secondary">
						<Link href="/login">Sign in</Link>
					</Button>
				</div>
			</div>
		);
	}

	const sessionEmail = authSession?.user?.email ?? "";
	const signedInEmailMatches =
		hasConfirmedSession &&
		sessionEmail &&
		inviteEmailMatches(sessionEmail, invite.email);

	return (
		<div>
			<div className="flex h-screen w-full items-center justify-center">
				<div className="flex w-full max-w-md flex-col items-center gap-4 px-6">
					<CardTitle className="flex items-center gap-2 text-2xl font-bold">
						{logo}
						{pageTitle}
					</CardTitle>

					{invite.userAlreadyExists ? (
						<div className="flex w-full flex-col gap-4">
							{hasConfirmedSession ? (
								signedInEmailMatches ? (
									<>
										<AlertBlock type="success">
											<span className="text-sm">
												You are signed in as{" "}
												<span className="font-medium">{sessionEmail}</span>.
												Accept to join{" "}
												<span className="font-medium">{organizationName}</span> as{" "}
												<span className="font-medium">{invite.role}</span>.
											</span>
										</AlertBlock>
										<div className="flex w-full flex-col gap-2 sm:flex-row">
											<Button
												className="w-full sm:flex-1"
												isLoading={acceptBusy}
												disabled={rejectBusy}
												onClick={() => void completeAccept()}
											>
												Accept invitation
											</Button>
											<Button
												className="w-full sm:flex-1"
												variant="outline"
												isLoading={rejectBusy}
												disabled={acceptBusy}
												onClick={() => void completeReject()}
											>
												Decline
											</Button>
										</div>
									</>
								) : (
									<>
										<AlertBlock type="warning">
											<span className="text-sm">
												Signed in as{" "}
												<span className="font-medium">{sessionEmail}</span>, but
												this invitation was sent to{" "}
												<span className="font-medium">{invite.email}</span>.
												Sign in with the invited email to continue.
											</span>
										</AlertBlock>
										<Button asChild className="w-full">
											<Link href={loginReturnTo}>Switch account</Link>
										</Button>
									</>
								)
							) : (
								<>
									<AlertBlock type="success">
										<span className="text-sm">
											Sign in to join{" "}
											<span className="font-medium">{organizationName}</span> as{" "}
											<span className="font-medium">{invite.role}</span>. Use the
											email{" "}
											<span className="font-medium">{invite.email}</span>.
										</span>
									</AlertBlock>
									<Button asChild className="w-full">
										<Link href={loginReturnTo}>Sign in</Link>
									</Button>
								</>
							)}
						</div>
					) : walletAuthEnabled ? (
						<div className="w-full">
							<AcceptInvitationWallet
								token={token}
								inviteEmail={invite.email}
								organizationId={invite.organizationId}
								organizationName={invite.organizationName ?? undefined}
							/>
						</div>
					) : (
						<>
							<CardDescription className="text-center">
								Create your account to join{" "}
								<span className="font-medium">{organizationName}</span> as{" "}
								<span className="font-medium">{invite.role}</span>.
							</CardDescription>
							<CardContent className="w-full p-0">
								<Form {...form}>
									<form
										onSubmit={form.handleSubmit(onSubmit)}
										className="grid gap-4"
									>
										<div className="space-y-4">
											<FormField
												control={form.control}
												name="name"
												render={({ field }) => (
													<FormItem>
														<FormLabel>First Name</FormLabel>
														<FormControl>
															<Input placeholder="John" {...field} />
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="lastName"
												render={({ field }) => (
													<FormItem>
														<FormLabel>Last Name</FormLabel>
														<FormControl>
															<Input placeholder="Doe" {...field} />
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="email"
												render={({ field }) => (
													<FormItem>
														<FormLabel>Email</FormLabel>
														<FormControl>
															<Input disabled placeholder="Email" {...field} />
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="password"
												render={({ field }) => (
													<FormItem>
														<FormLabel>Password</FormLabel>
														<FormControl>
															<Input
																type="password"
																placeholder="Password"
																{...field}
															/>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="confirmPassword"
												render={({ field }) => (
													<FormItem>
														<FormLabel>Confirm Password</FormLabel>
														<FormControl>
															<Input
																type="password"
																placeholder="Confirm Password"
																{...field}
															/>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
											<Button
												type="submit"
												isLoading={form.formState.isSubmitting}
												className="w-full"
											>
												Register
											</Button>
										</div>
										{isCloud ? (
											<div className="mt-4 flex w-full flex-row justify-between gap-2 text-sm">
												<Link
													className="text-muted-foreground hover:underline"
													href="/home"
												>
													Open app
												</Link>
											</div>
										) : null}
									</form>
								</Form>
							</CardContent>
						</>
					)}
				</div>
			</div>
		</div>
	);
};

export default Invitation;
Invitation.getLayout = (page: ReactElement) => {
	return <OnboardingLayout>{page}</OnboardingLayout>;
};