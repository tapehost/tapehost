import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { ExplorerAddress } from "@/components/wallet/explorer-address";
import { AlertBlock } from "@/components/shared/alert-block";
import { ProfileSettingsSection } from "@/components/dashboard/settings/profile/profile-settings-section";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { getPublicEmailForForm } from "@/lib/user-identity";
import { isSolidColorAvatar } from "@/lib/avatar-utils";
import { getFallbackAvatarInitials } from "@/lib/utils";
import { chainIdToName } from "@/lib/wallet-auth/supported-chains";
import { useProtectedTapehostUser } from "@/src/hooks/use-protected-tapehost-user";
import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import { useWalletAuthEnabled } from "@/src/hooks/use-wallet-auth-enabled";
import { api } from "@/utils/api";

const walletProfileSchema = z.object({
	firstName: z.string().max(120).optional(),
	lastName: z.string().max(120).optional(),
	email: z.union([z.literal(""), z.string().trim().email()]).optional(),
	image: z.string().optional(),
});

type WalletProfileForm = z.infer<typeof walletProfileSchema>;

const avatarSrc = (value?: string | null) => {
	if (!value) return undefined;
	if (value.startsWith("data:") || value.startsWith("http")) return value;
	if (value.startsWith("/")) return value;
	return undefined;
};

const hasCustomAvatar = (value?: string | null) => Boolean(value?.trim());

export const WalletProfileSettingsForm = () => {
	const walletAuthEnabled = useWalletAuthEnabled();
	const avatarInputRef = useRef<HTMLInputElement>(null);
	const { canFetchUserData, sessionWalletAddress } = useWalletTapehostSync();
	const { data, refetch, isPending } = useProtectedTapehostUser();
	const { data: linkStatus } = api.user.walletLinkStatus.useQuery(undefined, {
		enabled: walletAuthEnabled && canFetchUserData,
	});
	const {
		mutateAsync,
		isPending: isUpdating,
		isError,
		error,
	} = api.user.update.useMutation();

	const form = useForm<WalletProfileForm>({
		resolver: zodResolver(walletProfileSchema),
		defaultValues: {
			firstName: "",
			lastName: "",
			email: "",
			image: "",
		},
	});

	const firstName = form.watch("firstName");
	const lastName = form.watch("lastName");

	const avatarInitials = useMemo(
		() => getFallbackAvatarInitials(`${firstName ?? ""} ${lastName ?? ""}`.trim()),
		[firstName, lastName],
	);

	const walletAddress =
		linkStatus?.primaryWalletAddress ??
		linkStatus?.displayAddress ??
		sessionWalletAddress ??
		null;

	useEffect(() => {
		if (!data?.user) return;
		form.reset({
			firstName: data.user.firstName ?? "",
			lastName: data.user.lastName ?? "",
			email: getPublicEmailForForm(data.user.email),
			image: data.user.image ?? "",
		});
	}, [data?.user, form]);

	const onSubmit = async (values: WalletProfileForm) => {
		try {
			await mutateAsync({
				firstName: values.firstName?.trim() || undefined,
				lastName: values.lastName?.trim() || undefined,
				email: values.email?.trim()
					? values.email.toLowerCase()
					: undefined,
				image: values.image || undefined,
			});
			await refetch();
			form.reset(values);
			toast.success("Profile saved");
		} catch {
			toast.error("Could not save profile");
		}
	};

	const isDirty = form.formState.isDirty;

	if (isPending && !data) {
		return (
			<div className="flex min-h-[40vh] w-full items-center justify-center gap-2 text-sm text-muted-foreground">
				<span>Loading...</span>
				<Loader2 className="size-4 animate-spin" />
			</div>
		);
	}

	return (
		<div className="w-full space-y-6">
			<div>
				<h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
				<p className="mt-1 text-sm text-muted-foreground">
					Manage your personal details and how you appear in Tapehost.
				</p>
			</div>

			{isError ? <AlertBlock type="error">{error?.message}</AlertBlock> : null}

			<Form {...form}>
				<form
					onSubmit={form.handleSubmit(onSubmit)}
					className="flex w-full flex-col gap-4"
				>
					<ProfileSettingsSection
						title="Avatar"
						description="This is your avatar. Click the image to upload a custom one."
						footer={
							<p className="text-xs text-muted-foreground">
								An avatar is optional but recommended. Max 2MB.
							</p>
						}
					>
						<FormField
							control={form.control}
							name="image"
							render={({ field }) => (
								<FormItem>
									<div className="flex flex-wrap items-center gap-5 sm:gap-6">
										<button
											type="button"
											className="group relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
											onClick={() => avatarInputRef.current?.click()}
											aria-label="Upload avatar image"
										>
											<Avatar className="size-20 rounded-full border bg-muted/30 shadow-sm transition-shadow group-hover:shadow-md">
												{avatarSrc(field.value) ? (
													<AvatarImage
														src={avatarSrc(field.value)}
														alt="Profile avatar"
														className="rounded-full object-cover"
													/>
												) : null}
												{isSolidColorAvatar(field.value) ? (
													<AvatarFallback
														className="rounded-full"
														style={{ backgroundColor: field.value }}
													/>
												) : (
													<AvatarFallback className="rounded-full text-lg font-medium">
														{avatarInitials}
													</AvatarFallback>
												)}
											</Avatar>
										</button>
										{hasCustomAvatar(field.value) ? (
											<Button
												type="button"
												variant="outline"
												size="sm"
												className="h-9 min-w-24"
												onClick={() => field.onChange("")}
											>
												Remove
											</Button>
										) : null}
										<input
											ref={avatarInputRef}
											type="file"
											accept="image/*"
											className="hidden"
											onChange={(event) => {
												const file = event.target.files?.[0];
												if (!file) return;
												if (file.size > 2 * 1024 * 1024) {
													toast.error("Image must be less than 2MB");
													return;
												}
												const reader = new FileReader();
												reader.onload = (loadEvent) => {
													const result = loadEvent.target?.result;
													if (typeof result === "string") {
														field.onChange(result);
													}
												};
												reader.readAsDataURL(file);
												event.target.value = "";
											}}
										/>
									</div>
									<FormMessage />
								</FormItem>
							)}
						/>
					</ProfileSettingsSection>

					<ProfileSettingsSection
						title="Display name"
						description="Optional name shown in the dashboard and on shared resources."
					>
						<div className="grid gap-3 sm:grid-cols-2">
							<FormField
								control={form.control}
								name="firstName"
								render={({ field }) => (
									<FormItem>
										<FormControl>
											<Input
												className="h-10 bg-muted/20"
												placeholder="First name"
												autoComplete="given-name"
												{...field}
											/>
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
										<FormControl>
											<Input
												className="h-10 bg-muted/20"
												placeholder="Last name"
												autoComplete="family-name"
												{...field}
											/>
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
						</div>
					</ProfileSettingsSection>

					<ProfileSettingsSection
						title="Email"
						description="Optional contact email for receipts and notifications. Not required to use Tapehost."
					>
						<FormField
							control={form.control}
							name="email"
							render={({ field }) => (
								<FormItem>
									<FormControl>
										<Input
											className="h-10 bg-muted/20"
											type="email"
											placeholder="you@example.com"
											autoComplete="email"
											{...field}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
					</ProfileSettingsSection>

					{walletAddress ? (
						<ProfileSettingsSection
							title="Wallet"
							description="Your primary sign-in wallet on Tapehost. Open in the block explorer to view on-chain activity."
						>
							<div className="flex h-10 w-full items-center rounded-md border bg-muted/20 px-3">
								<ExplorerAddress
									address={walletAddress}
									chainId={linkStatus?.chainId}
								/>
							</div>
							{linkStatus?.chainId ? (
								<p className="mt-2 text-xs text-muted-foreground">
									Network: {chainIdToName(linkStatus.chainId)}
								</p>
							) : null}
						</ProfileSettingsSection>
					) : null}

					<div className="flex justify-end pt-2">
						<Button
							type="submit"
							disabled={!isDirty}
							isLoading={isUpdating}
							className="min-w-28"
						>
							Save
						</Button>
					</div>
				</form>
			</Form>
		</div>
	);
};