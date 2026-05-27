import { useState } from "react";
import { useAuth } from "@/context/auth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, BookMarked } from "lucide-react";

export default function Login() {
  const { login, signup } = useAuth();
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    let result: { error?: string };
    if (tab === "login") {
      result = await login(email, password);
    } else {
      result = await signup(email, username, password);
    }
    setLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      setLocation("/");
    }
  };

  return (
    <div className="flex flex-col min-h-[100dvh] bg-background items-center justify-center px-6">
      <div className="w-full max-w-[360px]">
        <div className="flex flex-col items-center mb-10">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
            <BookMarked size={28} className="text-primary" />
          </div>
          <h1 className="font-serif text-3xl font-semibold text-foreground">PocketNotebook</h1>
          <p className="text-muted-foreground text-sm mt-1">Your AI-powered research companion</p>
        </div>

        <div className="flex p-1 bg-muted rounded-xl mb-6">
          <button
            onClick={() => { setTab("login"); setError(""); }}
            className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${
              tab === "login" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
            }`}
          >
            Sign In
          </button>
          <button
            onClick={() => { setTab("signup"); setError(""); }}
            className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${
              tab === "signup" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-12 bg-card border-border"
          />
          {tab === "signup" && (
            <Input
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="h-12 bg-card border-border"
            />
          )}
          <Input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="h-12 bg-card border-border"
          />

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3">
              {error}
            </div>
          )}

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-12 text-base font-semibold rounded-xl mt-2"
          >
            {loading ? (
              <Loader2 size={18} className="animate-spin mr-2" />
            ) : null}
            {tab === "login" ? "Sign In" : "Create Account"}
          </Button>
        </form>
      </div>
    </div>
  );
}
