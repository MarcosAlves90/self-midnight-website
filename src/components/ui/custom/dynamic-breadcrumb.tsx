"use client";

import { Fragment } from "react";
import { useBreadcrumb } from "@/hooks/use-breadcrumb";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Skeleton } from "@/components/ui/skeleton";

export function DynamicBreadcrumb({ isLoading }: { isLoading?: boolean }) {
  const items = useBreadcrumb();
  if (!isLoading && items.length === 0) return null;

  return (
    <Breadcrumb aria-label="Você está aqui" className="min-w-0 flex-1">
      {isLoading ? (
        <Skeleton className="h-4 w-24 max-w-full" />
      ) : (
        <BreadcrumbList className="min-w-0 flex-nowrap">
          {items.map((item) => (
            <Fragment key={item.href}>
              {item.isCurrentPage ? (
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage
                    className="min-w-0 truncate"
                    title={item.label}
                  >
                    {item.label}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              ) : (
                <>
                  <BreadcrumbItem className="hidden shrink-0 sm:inline-flex">
                    <BreadcrumbLink href={item.href}>
                      {item.label}
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden shrink-0 sm:block" />
                </>
              )}
            </Fragment>
          ))}
        </BreadcrumbList>
      )}
    </Breadcrumb>
  );
}
