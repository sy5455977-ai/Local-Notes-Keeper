import { useState } from "react";
import { useRoute, Link, useLocation } from "wouter";
import { useGetNotebook, useDeleteNotebook, getListNotebooksQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, MoreVertical, Trash, Loader2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import SourcesTab from "@/components/sources-tab";
import ChatTab from "@/components/chat-tab";
import StudioTab from "@/components/studio-tab";
import { useToast } from "@/hooks/use-toast";

export default function NotebookDetail() {
  const [, params] = useRoute("/notebooks/:id");
  const id = params?.id ? parseInt(params.id, 10) : 0;
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState("chat");

  const { data: notebook, isLoading } = useGetNotebook(id, {
    query: { enabled: !!id, queryKey: ["getNotebook", id] } // Using a simplified key since we didn't import the generator
  });

  const deleteNotebook = useDeleteNotebook();

  const handleDelete = () => {
    if (confirm("Are you sure you want to delete this notebook?")) {
      deleteNotebook.mutate(
        { id },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListNotebooksQueryKey() });
            toast({ title: "Notebook deleted" });
            setLocation("/");
          },
          onError: () => {
            toast({ title: "Failed to delete", variant: "destructive" });
          }
        }
      );
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-[100dvh] p-6 bg-background">
        <Skeleton className="h-10 w-48 mb-8" />
        <Skeleton className="h-[60vh] w-full rounded-2xl" />
      </div>
    );
  }

  if (!notebook) {
    return (
      <div className="flex flex-col min-h-[100dvh] items-center justify-center p-6 bg-background text-center">
        <h2 className="text-xl font-semibold mb-2">Notebook not found</h2>
        <Link href="/" className="text-primary hover:underline">Go back home</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-[100dvh] bg-background">
      <header className="flex items-center justify-between p-4 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="flex items-center">
          <Link href="/" className="mr-3 text-muted-foreground hover:text-foreground transition-colors p-2 -ml-2 rounded-full hover:bg-muted">
            <ArrowLeft size={20} />
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-xl">{notebook.emoji}</span>
            <h1 className="font-serif font-semibold text-lg line-clamp-1">{notebook.title}</h1>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="p-2 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted transition-colors">
              <MoreVertical size={20} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={handleDelete} className="text-destructive focus:bg-destructive/10 focus:text-destructive cursor-pointer">
              <Trash className="mr-2 h-4 w-4" />
              <span>Delete Notebook</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <main className="flex-1 flex flex-col h-full relative">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col h-full">
          <div className="px-4 py-2 border-b border-border">
            <TabsList className="grid w-full grid-cols-3 bg-muted h-12 rounded-lg p-1">
              <TabsTrigger value="sources" className="rounded-md data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm transition-all text-sm font-medium">Sources</TabsTrigger>
              <TabsTrigger value="chat" className="rounded-md data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm transition-all text-sm font-medium">Chat</TabsTrigger>
              <TabsTrigger value="studio" className="rounded-md data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm transition-all text-sm font-medium">Studio</TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-hidden relative">
            <TabsContent value="sources" className="h-full m-0 p-0 overflow-y-auto outline-none data-[state=inactive]:hidden">
              <SourcesTab notebookId={id} />
            </TabsContent>
            
            <TabsContent value="chat" className="h-full m-0 p-0 overflow-hidden outline-none data-[state=inactive]:hidden">
              <ChatTab notebookId={id} notebookTitle={notebook.title} />
            </TabsContent>

            <TabsContent value="studio" className="h-full m-0 p-0 overflow-y-auto outline-none data-[state=inactive]:hidden">
              <StudioTab notebookId={id} />
            </TabsContent>
          </div>
        </Tabs>
      </main>
    </div>
  );
}