"use client";
import { Auth } from "../../components/Common";
export default function Page() {
  return <Auth register={"login" === "register"} />;
}
