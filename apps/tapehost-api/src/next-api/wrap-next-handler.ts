import type { NextApiRequest, NextApiResponse } from "next";
import type { Request, Response } from "express";

type NextHandler = (
	req: NextApiRequest,
	res: NextApiResponse,
) => void | Promise<void>;

/** Bridge Next.js `pages/api` handlers onto Express. */
export const wrapNextHandler = (handler: NextHandler) => {
	return (req: Request, res: Response) => {
		void Promise.resolve(handler(req as unknown as NextApiRequest, res as unknown as NextApiResponse));
	};
};