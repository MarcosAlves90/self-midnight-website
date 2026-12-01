import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function QuickActionLink({
  href,
  icon,
  title,
  description,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Card className="@container/card h-full py-3 shadow-xs transition-colors @lg/main:py-6 group-hover:bg-muted/50">
        <CardHeader className="gap-1 px-2.5 @lg/main:gap-2 @lg/main:px-6">
          <CardDescription className="col-span-full flex justify-center @lg/main:col-span-1 @lg/main:justify-start [&_svg]:size-4">
            {icon}
          </CardDescription>
          <CardTitle className="col-span-full min-w-0 break-words text-center text-xs font-semibold @lg/main:col-span-1 @lg/main:text-left @lg/main:text-xl">
            {title}
          </CardTitle>
          <CardAction className="hidden @lg/main:block">
            <ArrowUpRight
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
          </CardAction>
          <CardDescription className="hidden @lg/main:block">
            {description}
          </CardDescription>
        </CardHeader>
      </Card>
    </Link>
  );
}
