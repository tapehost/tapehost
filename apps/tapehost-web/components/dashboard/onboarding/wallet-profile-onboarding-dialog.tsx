import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { shortenWalletAddress } from "@/lib/wallet-auth/wallet-login-state";
import { usePathname } from "next/navigation";
import { api } from "@/utils/api";

const walletProfileSchema = z.object({
	firstName: z.string().max(120).optional(),
	lastName: z.string().max(120).optional(),
	email: z.union([z.literal(""), z.string().trim().email()]).optional(),
});

type WalletProfileForm = z.infer<typeof walletProfileSchema>;

export const WalletProfileOnboardingDialog = () => {
	const pathname = usePathname();
	const utils = api.useUtils();
	const { data: status } = api.user.walletProfileOnboardingStatus.useQuery();
	const { data: profile } = api.user.get.useQuery(undefined, {
		enabled: status?.shouldPrompt === true,
	});
	const [open, setOpen] = useState(false);

	const { mutateAsync: skip, isPending: isSkipping } =
		api.user.skipWalletProfileOnboarding.useMutation();
	const { mutateAsync: complete, isPending: isCompleting } =
		api.user.completeWalletProfileOnboarding.useMutation();

	const form = useForm<WalletProfileForm>({
		resolver: zodResolver(walletProfileSchema),
		defaultValues: {
			firstName: "",
			lastName: "",
			email: "",
		},
	});

	const onProfileSettings = pathname === "/profile";

	useEffect(() => {
		setOpen(status?.shouldPrompt === true && !onProfileSettings);
	}, [onProfileSettings, status?.shouldPrompt]);

	useEffect(() => {
		if (!profile?.user) return;
		form.reset({
			firstName: profile.user.firstName ?? "",
			lastName: profile.user.lastName ?? "",
			email: "",
		});
	}, [form, profile?.user]);

	const dismiss = async () => {
		await utils.user.walletProfileOnboardingStatus.invalidate();
		await utils.user.get.invalidate();
		setOpen(false);
	};

	const onSkip = async () => {
		try {
			await skip();
			toast.message("You can complete your profile anytime in Settings.");
			await dismiss();
		} catch {
			toast.error("Could not update onboarding state. Try again.");
		}
	};

	const onSubmit = async (values: WalletProfileForm) => {
		try {
			await complete({
				firstName: values.firstName?.trim() || undefined,
				lastName: values.lastName?.trim() || undefined,
				email: values.email?.trim() || undefined,
			});
			toast.success("Profile saved");
			await dismiss();
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "Could not save profile";
			toast.error(message);
		}
	};

	const walletLabel = status?.primaryWalletAddress
		? shortenWalletAddress(status.primaryWalletAddress)
		: null;

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (next) {
					setOpen(true);
					return;
				}
				if (status?.shouldPrompt) {
					void onSkip();
				} else {
					setOpen(false);
				}
			}}
		>
			<DialogContent className="sm:max-w-md" showCloseButton>
				<DialogHeader>
					<DialogTitle>Complete your profile (optional)</DialogTitle>
					<DialogDescription>
						You&apos;re signed in with wallet {walletLabel ? `(${walletLabel})` : ""}.
						Add a name or contact email if you want — you can skip and use Tapehost
						right away.
					</DialogDescription>
				</DialogHeader>

				<Form {...form}>
					<form
						onSubmit={form.handleSubmit(onSubmit)}
						className="grid gap-4 py-2"
						id="wallet-profile-onboarding"
					>
						<FormField
							control={form.control}
							name="firstName"
							render={({ field }) => (
								<FormItem>
									<FormLabel>First name</FormLabel>
									<FormControl>
										<Input placeholder="Optional" autoComplete="given-name" {...field} />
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
									<FormLabel>Last name</FormLabel>
									<FormControl>
										<Input placeholder="Optional" autoComplete="family-name" {...field} />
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
										<Input
											type="email"
											placeholder="Optional contact email"
											autoComplete="email"
											{...field}
										/>
									</FormControl>
									<FormDescription>
										Not required to use Tapehost. No verification needed to continue.
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>
					</form>
				</Form>

				<DialogFooter className="gap-2 sm:gap-0">
					<Button
						type="button"
						variant="ghost"
						onClick={onSkip}
						isLoading={isSkipping}
					>
						Skip for now
					</Button>
					<Button
						type="submit"
						form="wallet-profile-onboarding"
						isLoading={isCompleting}
					>
						Save and continue
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};