import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { PenBoxIcon, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { OrganizationLogo } from "@/components/shared/organization-logo";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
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
import { slugify } from "@/lib/slug";
import { api } from "@/utils/api";
import { resizeImage } from "@/utils/image-processing";
import { sanitizeSvg } from "@/utils/sanitize-svg";

const organizationSlugSchema = z
	.string()
	.min(1, "Organization slug is required")
	.max(64)
	.regex(
		/^[a-z0-9]+(?:-[a-z0-9]+)*$/,
		"Use lowercase letters, numbers, and hyphens only",
	);

const createOrganizationSchema = z.object({
	name: z.string().min(1, "Organization name is required"),
	slug: organizationSlugSchema,
	logo: z.string().optional(),
});

const updateOrganizationSchema = z.object({
	name: z.string().min(1, "Organization name is required"),
	slug: organizationSlugSchema,
	logo: z.string().optional(),
});

type CreateOrganizationFormValues = z.infer<typeof createOrganizationSchema>;
type UpdateOrganizationFormValues = z.infer<typeof updateOrganizationSchema>;

interface Props {
	organizationId?: string;
	children?: React.ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** When set, dialog is controlled externally (no trigger button). */
	hideTrigger?: boolean;
}

export function AddOrganization({
	organizationId,
	...rest
}: Props) {
	if (organizationId) {
		return <EditOrganization organizationId={organizationId} {...rest} />;
	}
	return <CreateOrganization {...rest} />;
}

function CreateOrganization({
	open: controlledOpen,
	onOpenChange: controlledOnOpenChange,
	hideTrigger = false,
}: Omit<Props, "organizationId">) {
	const [internalOpen, setInternalOpen] = useState(false);
	const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
	const [isUploading, setIsUploading] = useState(false);
	const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
	const [inviteDraft, setInviteDraft] = useState("");
	const [inviteEmails, setInviteEmails] = useState<string[]>([]);
	const uploadCounter = useRef(0);
	const isControlled = controlledOpen !== undefined;
	const open = isControlled ? controlledOpen : internalOpen;
	const setOpen = isControlled
		? controlledOnOpenChange || (() => {})
		: setInternalOpen;
	const utils = api.useUtils();
	const { mutateAsync: createOrganization, isPending } =
		api.organization.create.useMutation();

	const form = useForm<CreateOrganizationFormValues>({
		resolver: zodResolver(createOrganizationSchema),
		defaultValues: {
			name: "",
			slug: "",
			logo: "",
		},
	});

	const nameWatch = useWatch({
		control: form.control,
		name: "name",
	});
	const logoWatch = useWatch({
		control: form.control,
		name: "logo",
	});

	useEffect(() => {
		if (slugManuallyEdited) return;
		form.setValue("slug", slugify(nameWatch), { shouldValidate: false });
	}, [form, nameWatch, slugManuallyEdited]);

	const resetDialogState = () => {
		uploadCounter.current++;
		setIsUploading(false);
		setSlugManuallyEdited(false);
		setInviteDraft("");
		setInviteEmails([]);
		setUploadedFileName(null);
		form.reset({ name: "", slug: "", logo: "" });
	};

	const addInviteEmail = () => {
		const email = inviteDraft.trim().toLowerCase();
		if (!email) return;
		const parsed = z.string().email().safeParse(email);
		if (!parsed.success) {
			toast.error("Enter a valid email address");
			return;
		}
		if (inviteEmails.includes(email)) {
			toast.error("Email already added");
			return;
		}
		setInviteEmails((prev) => [...prev, email]);
		setInviteDraft("");
	};

	const onSubmitCreate = async (values: CreateOrganizationFormValues) => {
		if (isUploading) return;
		await createOrganization({
			name: values.name.trim(),
			slug: values.slug.trim(),
			logo: values.logo,
			inviteEmails: inviteEmails.length > 0 ? inviteEmails : undefined,
		})
			.then(() => {
				resetDialogState();
				toast.success("Organization created successfully");
				void utils.organization.all.invalidate();
				setOpen(false);
			})
			.catch((error) => {
				toast.error(error?.message ?? "Failed to create organization");
			});
	};

	const handleFileUpload = async (files: FileList | null) => {
		if (!files || files.length === 0) return;
		const file = files[0];
		if (!file) return;

		const currentUploadId = ++uploadCounter.current;
		setIsUploading(true);

		const allowedTypes = [
			"image/jpeg",
			"image/jpg",
			"image/png",
			"image/svg+xml",
			"image/webp",
		];
		const fileExtension = file.name.split(".").pop()?.toLowerCase();
		const allowedExtensions = ["jpg", "jpeg", "png", "svg", "webp"];

		if (
			!allowedTypes.includes(file.type) &&
			!allowedExtensions.includes(fileExtension || "")
		) {
			toast.error("Only JPG, JPEG, PNG, WEBP, and SVG files are allowed");
			setIsUploading(false);
			return;
		}

		if (file.size > 2 * 1024 * 1024) {
			toast.error("Image size must be less than 2MB");
			setIsUploading(false);
			return;
		}

		const isSvg = file.type === "image/svg+xml" || fileExtension === "svg";

		if (isSvg) {
			try {
				const text = await file.text();
				const sanitizedDataUrl = sanitizeSvg(text);
				if (currentUploadId !== uploadCounter.current) return;
				if (!sanitizedDataUrl) {
					toast.error("Invalid SVG file");
					return;
				}
				form.setValue("logo", sanitizedDataUrl);
				void form.trigger("logo");
				setUploadedFileName(file.name);
			} catch {
				if (currentUploadId === uploadCounter.current) {
					toast.error("Error processing SVG");
				}
			} finally {
				if (currentUploadId === uploadCounter.current) {
					setIsUploading(false);
				}
			}
			return;
		}

		try {
			const resizedDataUrl = await resizeImage(file, 256);
			if (currentUploadId !== uploadCounter.current) return;
			form.setValue("logo", resizedDataUrl);
			void form.trigger("logo");
			setUploadedFileName(file.name);
		} catch {
			if (currentUploadId === uploadCounter.current) {
				toast.error("Error processing image");
			}
		} finally {
			if (currentUploadId === uploadCounter.current) {
				setIsUploading(false);
			}
		}
	};

	const logoValue = logoWatch;
	const previewName = nameWatch || "Organization";

	return (
		<Dialog
			open={open}
			onOpenChange={(val) => {
				if (!val) {
					resetDialogState();
				}
				setOpen(val);
			}}
		>
			{!hideTrigger ? (
				<DialogTrigger asChild>
					<button
						type="button"
						className="flex w-full items-center gap-2 rounded-md p-2 text-left text-sm hover:bg-accent hover:text-accent-foreground"
					>
						<div className="flex size-6 items-center justify-center rounded-md border bg-background">
							<Plus className="size-4" />
						</div>
						<div className="font-medium text-muted-foreground">
							Create organization
						</div>
					</button>
				</DialogTrigger>
			) : null}
			{open ? (
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
				<DialogHeader className="space-y-2 text-left">
					<DialogTitle>Create an organization</DialogTitle>
					<DialogDescription>
						Organizations allow you to collaborate on shared projects, assign members
						permissions, and share Tapehost services.
					</DialogDescription>
				</DialogHeader>
					<Form {...form}>
						<form
							onSubmit={form.handleSubmit(onSubmitCreate)}
							className="flex flex-col gap-5"
						>
							<FormField
								control={form.control}
								name="name"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Organization name</FormLabel>
										<FormControl>
											<Input placeholder="Organization name" {...field} />
										</FormControl>
										<FormDescription>
											A human-readable name for your organization.
										</FormDescription>
										<FormMessage />
									</FormItem>
								)}
							/>
							<FormField
								control={form.control}
								name="slug"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Organization slug</FormLabel>
										<FormControl>
											<Input
												placeholder="organization-slug"
												{...field}
												onChange={(event) => {
													setSlugManuallyEdited(true);
													field.onChange(event.target.value);
												}}
											/>
										</FormControl>
										<FormDescription>
											A unique URL-friendly identifier. Slugs are generated from
											the organization name but can be edited.
										</FormDescription>
										<FormMessage />
									</FormItem>
								)}
							/>
							<FormField
								control={form.control}
								name="logo"
								render={() => (
									<FormItem>
										<FormLabel>Organization avatar (optional)</FormLabel>
										<FormControl>
											<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed bg-muted/20 p-6">
												<div className="flex size-16 items-center justify-center overflow-hidden rounded-full border bg-background">
													{logoValue ? (
														// biome-ignore lint/performance/noImgElement: logo preview
														<img
															src={logoValue}
															alt="Organization avatar preview"
															className="size-full object-cover"
														/>
													) : (
														<OrganizationLogo
															name={previewName}
															className="size-16 text-base"
														/>
													)}
												</div>
												<p className="text-center text-sm text-muted-foreground">
													Drag and drop your organization avatar
													{uploadedFileName ? ` (${uploadedFileName})` : ""}
												</p>
													<Button type="button" variant="outline" size="sm" asChild>
													<label className="cursor-pointer">
														Choose file…
														<input
															type="file"
															className="sr-only"
															accept=".jpg,.jpeg,.png,.svg,.webp,image/jpeg,image/png,image/svg+xml,image/webp"
															onChange={(event) => {
																void handleFileUpload(event.target.files);
																event.target.value = "";
															}}
														/>
													</label>
												</Button>
												{logoValue ? (
													<Button
														type="button"
														variant="ghost"
														size="sm"
														onClick={() => {
															form.setValue("logo", "");
															setUploadedFileName(null);
														}}
													>
														Remove avatar
													</Button>
												) : null}
											</div>
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
							<div className="space-y-2">
								<FormLabel>Invite members (optional)</FormLabel>
								<FormDescription>
									Add collaborators now. They receive member access when they
									accept the invitation.
								</FormDescription>
								<div className="flex gap-2">
									<Input
										type="email"
										placeholder="collaborator@example.com"
										value={inviteDraft}
										onChange={(event) => setInviteDraft(event.target.value)}
										onKeyDown={(event) => {
											if (event.key === "Enter") {
												event.preventDefault();
												addInviteEmail();
											}
										}}
									/>
									<Button
										type="button"
										variant="outline"
										size="icon"
										onClick={addInviteEmail}
										aria-label="Add invite email"
									>
										<Plus className="size-4" />
									</Button>
								</div>
								{inviteEmails.length > 0 ? (
									<ul className="flex flex-wrap gap-2">
										{inviteEmails.map((email) => (
											<li
												key={email}
												className="flex items-center gap-1 rounded-full border bg-muted/40 px-2.5 py-1 text-xs"
											>
												<span>{email}</span>
												<button
													type="button"
													className="text-muted-foreground hover:text-foreground"
													onClick={() =>
														setInviteEmails((prev) =>
															prev.filter((entry) => entry !== email),
														)
													}
													aria-label={`Remove ${email}`}
												>
													<X className="size-3" />
												</button>
											</li>
										))}
									</ul>
								) : null}
							</div>
							<DialogFooter className="gap-2 sm:justify-between">
								<Button
									type="button"
									variant="ghost"
									onClick={() => setOpen(false)}
								>
									Cancel
								</Button>
								<Button
									type="submit"
									isLoading={isPending || isUploading}
								>
									Create
								</Button>
							</DialogFooter>
						</form>
					</Form>
			</DialogContent>
			) : null}
		</Dialog>
	);
}

function EditOrganization({
	organizationId,
	open: controlledOpen,
	onOpenChange: controlledOnOpenChange,
	hideTrigger = false,
}: Props & { organizationId: string }) {
	const [internalOpen, setInternalOpen] = useState(false);
	const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
	const [isUploading, setIsUploading] = useState(false);
	const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
	const uploadCounter = useRef(0);
	const isControlled = controlledOpen !== undefined;
	const open = isControlled ? controlledOpen : internalOpen;
	const setOpen = isControlled
		? controlledOnOpenChange || (() => {})
		: setInternalOpen;
	const utils = api.useUtils();
	const { data: organization } = api.organization.one.useQuery(
		{ organizationId },
		{ enabled: open, refetchOnWindowFocus: false },
	);
	const { mutateAsync: updateOrganization, isPending } =
		api.organization.update.useMutation();

	const form = useForm<UpdateOrganizationFormValues>({
		resolver: zodResolver(updateOrganizationSchema),
		defaultValues: {
			name: "",
			slug: "",
			logo: "",
		},
	});

	const nameWatch = useWatch({ control: form.control, name: "name" });
	const logoWatch = useWatch({ control: form.control, name: "logo" });

	useEffect(() => {
		if (slugManuallyEdited) return;
		form.setValue("slug", slugify(nameWatch), { shouldValidate: false });
	}, [form, nameWatch, slugManuallyEdited]);

	useEffect(() => {
		if (!organization) return;
		uploadCounter.current++;
		setIsUploading(false);
		const slugFromName = slugify(organization.name);
		const storedSlug = organization.slug ?? slugFromName;
		const hasCustomSlug =
			organization.slug != null &&
			organization.slug !== "" &&
			organization.slug !== slugFromName;
		setSlugManuallyEdited(hasCustomSlug);
		form.reset({
			name: organization.name,
			slug: storedSlug,
			logo: organization.logo || "",
		});
		setUploadedFileName(null);
	}, [form, organization]);

	const handleFileUpload = async (files: FileList | null) => {
		if (!files || files.length === 0) return;
		const file = files[0];
		if (!file) return;

		const currentUploadId = ++uploadCounter.current;
		setIsUploading(true);

		const allowedTypes = [
			"image/jpeg",
			"image/jpg",
			"image/png",
			"image/svg+xml",
			"image/webp",
		];
		const fileExtension = file.name.split(".").pop()?.toLowerCase();
		const allowedExtensions = ["jpg", "jpeg", "png", "svg", "webp"];

		if (
			!allowedTypes.includes(file.type) &&
			!allowedExtensions.includes(fileExtension || "")
		) {
			toast.error("Only JPG, JPEG, PNG, WEBP, and SVG files are allowed");
			setIsUploading(false);
			return;
		}

		if (file.size > 2 * 1024 * 1024) {
			toast.error("Image size must be less than 2MB");
			setIsUploading(false);
			return;
		}

		const isSvg = file.type === "image/svg+xml" || fileExtension === "svg";

		if (isSvg) {
			try {
				const text = await file.text();
				const sanitizedDataUrl = sanitizeSvg(text);
				if (currentUploadId !== uploadCounter.current) return;
				if (!sanitizedDataUrl) {
					toast.error("Invalid SVG file");
					return;
				}
				form.setValue("logo", sanitizedDataUrl);
				void form.trigger("logo");
				setUploadedFileName(file.name);
			} catch {
				if (currentUploadId === uploadCounter.current) {
					toast.error("Error processing SVG");
				}
			} finally {
				if (currentUploadId === uploadCounter.current) {
					setIsUploading(false);
				}
			}
			return;
		}

		try {
			const resizedDataUrl = await resizeImage(file, 256);
			if (currentUploadId !== uploadCounter.current) return;
			form.setValue("logo", resizedDataUrl);
			void form.trigger("logo");
			setUploadedFileName(file.name);
		} catch {
			if (currentUploadId === uploadCounter.current) {
				toast.error("Error processing image");
			}
		} finally {
			if (currentUploadId === uploadCounter.current) {
				setIsUploading(false);
			}
		}
	};

	const onSubmit = async (values: UpdateOrganizationFormValues) => {
		if (isUploading) return;
		await updateOrganization({
			name: values.name,
			slug: values.slug.trim(),
			logo: values.logo,
			organizationId,
		})
			.then(() => {
				form.reset();
				setUploadedFileName(null);
				toast.success("Organization updated successfully");
				void utils.organization.all.invalidate();
				void utils.organization.one.invalidate({ organizationId });
				void utils.organization.active.invalidate();
				setOpen(false);
			})
			.catch((error) => {
				toast.error(error?.message ?? "Failed to update organization");
			});
	};

	const logoValue = logoWatch;
	const previewName = nameWatch || "Organization";

	return (
		<Dialog
			open={open}
			onOpenChange={(val) => {
				if (!val) {
					uploadCounter.current++;
					setIsUploading(false);
					setSlugManuallyEdited(false);
					setUploadedFileName(null);
					form.reset();
				}
				setOpen(val);
			}}
		>
			{!hideTrigger ? (
				<DialogTrigger asChild>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="group hover:bg-blue-500/10"
						title="Edit organization"
					>
						<PenBoxIcon className="size-3.5 text-primary group-hover:text-blue-500" />
					</Button>
				</DialogTrigger>
			) : null}
			{open ? (
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[480px]">
				<DialogHeader className="space-y-2 text-left">
					<DialogTitle>Update organization</DialogTitle>
					<DialogDescription>
						Change how this organization appears in the sidebar and on shared
						projects.
					</DialogDescription>
				</DialogHeader>
				<Form {...form}>
					<form
						onSubmit={form.handleSubmit(onSubmit)}
						className="flex flex-col gap-5"
					>
						<FormField
							control={form.control}
							name="logo"
							render={() => (
								<FormItem>
									<FormLabel>Organization avatar</FormLabel>
									<FormControl>
										<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed bg-muted/20 p-5">
											<div className="flex size-20 items-center justify-center overflow-hidden rounded-full border bg-background shadow-sm">
												{logoValue ? (
													// biome-ignore lint/performance/noImgElement: logo preview
													<img
														src={logoValue}
														alt="Organization avatar preview"
														className="size-full object-cover"
													/>
												) : (
													<OrganizationLogo
														name={previewName}
														className="size-20 text-lg"
													/>
												)}
											</div>
											<p className="text-center text-sm text-muted-foreground">
												JPG, PNG, WEBP, or SVG up to 2MB
												{uploadedFileName ? ` · ${uploadedFileName}` : ""}
											</p>
											<div className="flex flex-wrap items-center justify-center gap-2">
												<Button
													type="button"
													variant="outline"
													size="sm"
													asChild
												>
													<label className="cursor-pointer">
														Choose file…
														<input
															type="file"
															className="sr-only"
															accept=".jpg,.jpeg,.png,.svg,.webp,image/jpeg,image/png,image/svg+xml,image/webp"
															onChange={(event) => {
																void handleFileUpload(event.target.files);
																event.target.value = "";
															}}
														/>
													</label>
												</Button>
												{logoValue ? (
													<Button
														type="button"
														variant="ghost"
														size="sm"
														onClick={() => {
															form.setValue("logo", "");
															setUploadedFileName(null);
														}}
													>
														Remove
													</Button>
												) : null}
											</div>
										</div>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="name"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Organization name</FormLabel>
									<FormControl>
										<Input placeholder="Organization name" {...field} />
									</FormControl>
									<FormDescription>
										A human-readable name for your organization.
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="slug"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Organization slug</FormLabel>
									<FormControl>
										<Input
											placeholder="organization-slug"
											{...field}
											onChange={(event) => {
												setSlugManuallyEdited(true);
												field.onChange(event.target.value);
											}}
										/>
									</FormControl>
									<FormDescription>
										A unique URL-friendly identifier. Slugs are generated from
										the organization name but can be edited.
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>
						<DialogFooter className="gap-2 sm:justify-end">
							<Button
								type="button"
								variant="outline"
								onClick={() => setOpen(false)}
							>
								Cancel
							</Button>
							<Button
								type="submit"
								disabled={!organization}
								isLoading={isPending || isUploading}
							>
								Save changes
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
			) : null}
		</Dialog>
	);
}