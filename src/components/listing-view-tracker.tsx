"use client";
import {useEffect} from "react";
export function ListingViewTracker({listingId}:{listingId:string}){useEffect(()=>{const key=`synthsynd-view-${listingId}`;if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,"1");void fetch(`/api/listings/${listingId}/view`,{method:"POST",keepalive:true});},[listingId]);return null;}
