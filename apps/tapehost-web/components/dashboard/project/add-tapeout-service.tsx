import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { CircuitBoard, Globe } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { AlertBlock } from "@/components/shared/alert-block";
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
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { slugify } from "@/lib/slug";
import { api } from "@/utils/api";
import { APP_NAME_MESSAGE, APP_NAME_REGEX } from "@/utils/schema";

const tapeoutServiceKindSchema = z.enum(["deweb_frontend", "tapeout_circuits"]);

const AddTapeoutServiceSchema = z.object({
	name: z.string().min(1, { message: "Name is required" }),
	appName: z
		.string()
		.min(1, { message: "App name is required" })
		.regex(APP_NAME_REGEX, { message: APP_NAME_MESSAGE }),
	description: z.string().optional(),
	tapeoutServiceKind: tapeoutServiceKindSchema,
});

type AddTapeoutService = z.infer<typeof AddTapeoutServiceSchema>;

const SERVICE_META = {
	deweb_frontend: {
		label: "DeWEB frontend",
		defaultName: "DeWEB Frontend",
		defaultDescription:
			"Static frontend: build with tapehost-build, publish to TapeOut DeWEB.",
		icon: Globe,
	},
	tapeout_circuits: {
		label: "TapeOut circuits",
		defaultName: "TapeOut Circuits",
		defaultDescription:
			"TapeOut circuit package: build artifacts published on-chain.",
		icon: CircuitBoard,
	},
} as const;

interface Props {
	environmentId: string;
	projectName?: string;
	kind: keyof typeof SERVICE_META;
}

export const AddTapeoutService = ({ environmentId, projectName, kind }: Props) => {
	const meta = SERVICE_META[kind];
	const Icon = meta.icon;
	const utils = api.useUtils();
	const slug = slugify(projectName);
	const [visible, setVisible] = useState(false);

	const { mutateAsync, isPending, error, isError } =
		api.application.create.useMutation();

	const form = useForm<AddTapeoutService>({
		defaultValues: {
			name: meta.defaultName,
			appName: `${slug}-${slugify(meta.defaultName)}`,
			description: meta.defaultDescription,
			tapeoutServiceKind: kind,
		},
		resolver: zodResolver(AddTapeoutServiceSchema),
	});

	const onSubmit = async (data: AddTapeoutService) => {
		await mutateAsync({
			name: data.name,
			appName: data.appName,
			description: data.description,
			environmentId,
			tapeoutServiceKind: data.tapeoutServiceKind,
		})
			.then(async () => {
				toast.success(`${meta.label} created`);
				setVisible(false);
				await utils.environment.one.invalidate({ environmentId });
			})
			.catch(() => {
				toast.error("Error creating the service");
			});
	};

	return (
		<Dialog open={visible} onOpenChange={setVisible}>
			<DialogTrigger className="w-full">
				<DropdownMenuItem
					className="w-full cursor-pointer space-x-3"
					onSelect={(e) => e.preventDefault()}
				>
					<Icon className="size-4 text-muted-foreground" />
					<span>{meta.label}</span>
				</DropdownMenuItem>
			</DialogTrigger>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Create {meta.label}</DialogTitle>
					<DialogDescription>
						Deploy to TapeOut (build off-box, publish on-chain). No Docker
						server required.
					</DialogDescription>
				</DialogHeader>
				{isError && <AlertBlock type="error">{error?.message}</AlertBlock>}
				<Form {...form}>
					<form
						id={`tapeout-service-${kind}`}
						onSubmit={form.handleSubmit(onSubmit)}
						className="grid w-full gap-4"
					>
						<FormField
							control={form.control}
							name="name"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Name</FormLabel>
									<FormControl>
										<Input
											placeholder={meta.defaultName}
											{...field}
											onChange={(e) => {
												const val = e.target.value || "";
												const serviceName = slugify(val.trim());
												form.setValue("appName", `${slug}-${serviceName}`);
												field.onChange(val);
											}}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="appName"
							render={({ field }) => (
								<FormItem>
									<FormLabel>App name</FormLabel>
									<FormControl>
										<Input placeholder="my-deweb-site" {...field} />
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="description"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Description</FormLabel>
									<FormControl>
										<Textarea
											className="resize-none"
											{...field}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
					</form>
					<DialogFooter>
						<Button
							isLoading={isPending}
							form={`tapeout-service-${kind}`}
							type="submit"
						>
							Create
						</Button>
					</DialogFooter>
				</Form>
			</DialogContent>
		</Dialog>
	);
};